import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built in .scratch/ico-to-jpg-probe/probe.mjs; the probe JPGs beside them are
// code-equivalent Node Magick WASM x86 outputs mirroring image-codecs.ts):
// multi.ico — 580 bytes, ICONDIR reserved 0 / type 1 / count 3: entry 0 is 16 x 16 px, 107-byte
//   PNG at offset 54, solid 36, 180, 90 green; entry 1 is 64 x 64 px, 271-byte PNG at offset 161
//   (left half opaque 220, 36, 34; top-right quarter transparent; bottom-right quarter opaque
//   32, 120, 208); entry 2 is 32 x 32 px, 148-byte PNG at offset 432, solid 238, 196, 48 yellow.
//   Areas 256 / 4,096 / 1,024, so largestIcoEntry pins entry 1 (frameIndex 1, frameCount 1).
// reversed.ico — 580 bytes, same entries ordered 64 / 32 / 16 px (largest pins entry 0).
// single.ico — 293 bytes, count 1, only the 64 x 64 px entry (271-byte PNG at offset 22).
// multi.jpg / reversed.jpg / single.jpg — probe outputs: all 392 bytes, JPEG SOI FF D8 FF, SOF0
//   baseline, sampling 0x11 on all components, 64 x 64 px, no alpha, byte-identical to each other
//   (same chosen entry; directory order / extra entries do not change the decode). Probe pixels
//   at default quality 92 (quality ?? 92, alpha removed over white): (8,32) 220, 36, 34;
//   (48,48) 32, 120, 209; transparent quarter centre (48,16) exactly 255, 255, 255; deviation vs
//   the white-flattened chosen PNG max 1 per channel (mean 0.083). Quality 100 probe: 403 bytes,
//   same centres/max. Quality 75 probe: 334 bytes, centres within 2, whole-picture max 64
//   (mean 1.369). Width 32: 32 x 32 px, 445 bytes.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts (ICO read with
// frameIndex pinned to the largest-directory-area entry), not native browser ICO/JPEG handling,
// so native format support does not gate the conversion result. Browser assertions check ICONDIR
// structure, SOI bytes, dimensions, the exact white-flattened centre and opaque pixels within
// the probe-measured tolerance, plus a broad byte range — not byte identity with the Node probe
// outputs, which is not claimed across wasm runtimes.
const multiIcoPath = fileURLToPath(new URL('./fixtures/examples/ico-to-jpg/multi.ico', import.meta.url));
const reversedIcoPath = fileURLToPath(new URL('./fixtures/examples/ico-to-jpg/reversed.ico', import.meta.url));
const singleIcoPath = fileURLToPath(new URL('./fixtures/examples/ico-to-jpg/single.ico', import.meta.url));
const multiJpgPath = fileURLToPath(new URL('./fixtures/examples/ico-to-jpg/multi.jpg', import.meta.url));
const reversedJpgPath = fileURLToPath(new URL('./fixtures/examples/ico-to-jpg/reversed.jpg', import.meta.url));
const singleJpgPath = fileURLToPath(new URL('./fixtures/examples/ico-to-jpg/single.jpg', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number, page = 0) {
  const { data, info } = await sharp(buffer, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Lossy JPEG decode: opaque channels may move by the probe-measured amount (max 1 at centres at
// quality 92; tolerance 6 allows encoder/runtime variation). JPG has no alpha, so only RGB is
// compared; the white-flattened centre is asserted exactly (large flat block, probe-exact).
function expectRgbClose(actual: readonly number[], expected: readonly number[], tolerance = 6) {
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - expected[channel]), `channel ${channel}`).toBeLessThanOrEqual(tolerance);
  }
}

function expectWhite(actual: readonly number[]) {
  expect(actual.slice(0, 3)).toEqual([255, 255, 255]);
}

function expectJpegSoi(buffer: Buffer) {
  expect(buffer[0]).toBe(0xff);
  expect(buffer[1]).toBe(0xd8);
  expect(buffer[2]).toBe(0xff);
}

// ICONDIR structure: reserved u16le, type u16le (1 = icon), count u16le, then 16-byte entries
// (width byte, height byte, colour count, reserved, planes, bit count, bytesInRes u32le,
// imageOffset u32le). A 0 width/height byte means 256 px (mirrors largestIcoEntry).
function parseIcondir(buffer: Buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const reserved = view.getUint16(0, true);
  const type = view.getUint16(2, true);
  const count = view.getUint16(4, true);
  const entries = Array.from({ length: count }, (_, index) => {
    const offset = 6 + index * 16;
    const widthByte = buffer[offset];
    const heightByte = buffer[offset + 1];
    return {
      index,
      widthByte,
      heightByte,
      width: widthByte || 256,
      height: heightByte || 256,
      area: (widthByte || 256) * (heightByte || 256),
      planes: view.getUint16(offset + 4, true),
      bits: view.getUint16(offset + 6, true),
      bytesInRes: view.getUint32(offset + 8, true),
      imageOffset: view.getUint32(offset + 12, true),
    };
  });
  return { reserved, type, count, entries };
}

function entryPng(buffer: Buffer, index: number) {
  const { entries } = parseIcondir(buffer);
  const entry = entries[index];
  return buffer.subarray(entry.imageOffset, entry.imageOffset + entry.bytesInRes);
}

// The non-chosen probe entries are solid green (16 px) and solid yellow (32 px); the chosen
// entry's zones must be far from both solids at every sampled point.
function expectFarFromOtherEntries(actual: readonly number[]) {
  const [r, g, b] = actual;
  expect(Math.abs(r - 36) + Math.abs(g - 180) + Math.abs(b - 90), 'distance to 16px green entry').toBeGreaterThan(60);
  expect(Math.abs(r - 238) + Math.abs(g - 196) + Math.abs(b - 48), 'distance to 32px yellow entry').toBeGreaterThan(60);
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert ICO to JPG"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 180_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('ico-to-jpg landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/ico-to-jpg/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/ico-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert ICO to JPG', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'entry-selection', 'worked-example', 'white-flatten-quality', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ij-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture set really is the 580-byte 3-entry ICO (largest = middle 64 px entry),
  // its 580-byte reversal and 293-byte single-entry form, and the three 392-byte probe JPGs.
  const multiIco = await readFile(multiIcoPath);
  const reversedIco = await readFile(reversedIcoPath);
  const singleIco = await readFile(singleIcoPath);
  const multiJpg = await readFile(multiJpgPath);
  const reversedJpg = await readFile(reversedJpgPath);
  const singleJpg = await readFile(singleJpgPath);

  expect(multiIco.length).toBe(580);
  expect(parseIcondir(multiIco)).toMatchObject({ reserved: 0, type: 1, count: 3 });
  expect(parseIcondir(multiIco).entries).toEqual([
    expect.objectContaining({ index: 0, widthByte: 16, heightByte: 16, width: 16, height: 16, area: 256, bytesInRes: 107, imageOffset: 54 }),
    expect.objectContaining({ index: 1, widthByte: 64, heightByte: 64, width: 64, height: 64, area: 4096, bytesInRes: 271, imageOffset: 161 }),
    expect.objectContaining({ index: 2, widthByte: 32, heightByte: 32, width: 32, height: 32, area: 1024, bytesInRes: 148, imageOffset: 432 }),
  ]);
  for (const entry of parseIcondir(multiIco).entries) {
    expect(multiIco.subarray(entry.imageOffset, entry.imageOffset + 4).toString('hex')).toBe('89504e47'); // PNG signature
    expect(entry.bytesInRes).toBeGreaterThan(0);
    expect(entry.imageOffset + entry.bytesInRes).toBeLessThanOrEqual(multiIco.length);
  }
  // Largest-area entry is the middle one — neither first (what an unpinned read picks) nor last.
  const areas = parseIcondir(multiIco).entries.map((entry) => entry.area);
  expect(areas.indexOf(Math.max(...areas))).toBe(1);

  // Entry payloads are the PNGs the directory claims: 16 px solid green, 64 px zoned, 32 px yellow.
  await expect(sharp(entryPng(multiIco, 0)).metadata()).resolves.toMatchObject({ format: 'png', width: 16, height: 16, hasAlpha: true });
  expect(await pixel(entryPng(multiIco, 0), 8, 8)).toEqual([36, 180, 90, 255]);
  await expect(sharp(entryPng(multiIco, 1)).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 64, hasAlpha: true });
  expect(await pixel(entryPng(multiIco, 1), 8, 32)).toEqual([220, 36, 34, 255]);
  expect(await pixel(entryPng(multiIco, 1), 48, 16)).toEqual([0, 0, 0, 0]); // transparent quarter
  expect(await pixel(entryPng(multiIco, 1), 48, 48)).toEqual([32, 120, 208, 255]);
  await expect(sharp(entryPng(multiIco, 2)).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 32, hasAlpha: true });
  expect(await pixel(entryPng(multiIco, 2), 16, 16)).toEqual([238, 196, 48, 255]);

  expect(reversedIco.length).toBe(580);
  expect(parseIcondir(reversedIco)).toMatchObject({ reserved: 0, type: 1, count: 3 });
  expect(parseIcondir(reversedIco).entries.map((entry) => [entry.width, entry.bytesInRes, entry.imageOffset])).toEqual([
    [64, 271, 54],
    [32, 148, 325],
    [16, 107, 473],
  ]);
  expect(entryPng(reversedIco, 0).equals(entryPng(multiIco, 1))).toBe(true); // same chosen PNG, listed first

  expect(singleIco.length).toBe(293);
  expect(parseIcondir(singleIco)).toMatchObject({ reserved: 0, type: 1, count: 1 });
  expect(parseIcondir(singleIco).entries).toEqual([
    expect.objectContaining({ index: 0, width: 64, height: 64, area: 4096, bytesInRes: 271, imageOffset: 22 }),
  ]);
  expect(entryPng(singleIco, 0).equals(entryPng(multiIco, 1))).toBe(true);

  for (const jpg of [multiJpg, reversedJpg, singleJpg]) {
    expect(jpg.length).toBe(392);
    expectJpegSoi(jpg);
    await expect(sharp(jpg).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 64, hasAlpha: false, channels: 3 });
    expectRgbClose(await pixel(jpg, 8, 32), [220, 36, 34]);
    expectRgbClose(await pixel(jpg, 48, 48), [32, 120, 208]);
    expectWhite(await pixel(jpg, 48, 16)); // transparent quarter flattened to white (exact in probe)
    for (const [x, y] of [[8, 32], [48, 16], [48, 48]]) expectFarFromOtherEntries(await pixel(jpg, x, y));
  }
  expect(reversedJpg.equals(multiJpg)).toBe(true); // probe: reordered directory, same chosen entry
  expect(singleJpg.equals(multiJpg)).toBe(true); // probe: single entry, same chosen entry

  // Steps quote the real controls; JPG quality defaults to 92 when blank.
  const steps = page.locator('.ij-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose ICO');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('Convert ICO to JPG');
  await expect(steps).toContainText('photo.jpg');

  // Entry-selection section makes the largest-entry pin prominent: middle entry, reversal, tie/256.
  const selection = page.locator('section[aria-labelledby="entry-selection"]');
  await expect(selection).toContainText('largest entry is decoded');
  await expect(selection).toContainText('580 bytes');
  await expect(selection).toContainText('Entry 0 is 16 × 16');
  await expect(selection).toContainText('entry 1');
  await expect(selection).toContainText('byte-identical');
  await expect(selection).toContainText('293 bytes');
  await expect(selection).toContainText('0 means 256');
  await expect(selection).toContainText('first listed wins');
  await expect(selection).toContainText('1,055-byte');

  // Worked example carries probe-verified dimensions, bytes and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 64');
  await expect(worked).toContainText('271 bytes');
  await expect(worked).toContainText('392-byte JPG');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('32, 120, 209');
  await expect(worked).toContainText('255, 255, 255');
  await expect(worked).toContainText('403-byte');
  await expect(worked).toContainText('334-byte');
  await expect(worked).toContainText('32 × 32');
  await expect(worked).toContainText('445 bytes');
  await expect(page.locator('a[href="/image-tools/ico-to-png/"]').first()).toBeVisible();

  // White-flatten/quality section: partial alpha blends toward white, default 92, sRGB mapping.
  const flatten = page.locator('section[aria-labelledby="white-flatten-quality"]');
  await expect(flatten).toContainText('half-transparent');
  await expect(flatten).toContainText('176, 202, 227');
  await expect(flatten).toContainText('Blank quality means 92');
  await expect(flatten).toContainText('8-bit sRGB');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.ij-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('photo.jpg');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  const visibleQuestions = await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim()));
  expect(faqNode.mainEntity.length).toBe(visibleQuestions.length);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('ico-to-jpg multi-entry fixture runs through the real controls: chosen 64px entry, JPEG SOI, pixels in tolerance, white centre exact, width fit', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/ico-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(multiIcoPath);

  // Defaults (both size fields blank, quality 92): the 64 px middle entry — not the first-listed
  // 16 px green entry an unpinned read would take — as a JPEG at the same dimensions, no alpha,
  // opaque pixels within probe tolerance, transparent quarter exactly white, far from both solids.
  const full = await convert(page, 'multi.jpg');
  expectJpegSoi(full);
  expect(full.length).toBeGreaterThanOrEqual(200); // broad range only; no browser byte-identity claim
  expect(full.length).toBeLessThanOrEqual(600);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 64, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(full, 8, 32), [220, 36, 34]);
  expectRgbClose(await pixel(full, 48, 48), [32, 120, 208]);
  expectWhite(await pixel(full, 48, 16));
  for (const [x, y] of [[8, 32], [48, 16], [48, 48]]) expectFarFromOtherEntries(await pixel(full, x, y));

  // Width only: fits proportionally to 32 x 32 px, pixel zones intact, white centre exact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'multi.jpg');
  expectJpegSoi(fitted);
  expect(fitted.length).toBeGreaterThanOrEqual(200);
  expect(fitted.length).toBeLessThanOrEqual(700);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 32, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(fitted, 8, 16), [220, 36, 34]);
  expectRgbClose(await pixel(fitted, 24, 24), [32, 120, 208]);
  expectWhite(await pixel(fitted, 24, 8));
});

test('ico-to-jpg entry-order reversal and single-entry fixtures decode the same 64px entry in the browser', async ({ page }) => {
  test.setTimeout(300_000);

  // Reversed directory (64 px entry listed first): still the 64 px zoned entry, not green/yellow.
  await page.goto('/image-tools/ico-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(reversedIcoPath);
  const reversed = await convert(page, 'reversed.jpg');
  expectJpegSoi(reversed);
  expect(reversed.length).toBeGreaterThanOrEqual(200);
  expect(reversed.length).toBeLessThanOrEqual(600);
  await expect(sharp(reversed).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 64, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(reversed, 8, 32), [220, 36, 34]);
  expectRgbClose(await pixel(reversed, 48, 48), [32, 120, 208]);
  expectWhite(await pixel(reversed, 48, 16));
  for (const [x, y] of [[8, 32], [48, 16], [48, 48]]) expectFarFromOtherEntries(await pixel(reversed, x, y));

  // Single-entry ICO holding only that 64 px entry: same decoded picture in the browser.
  await page.goto('/image-tools/ico-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(singleIcoPath);
  const single = await convert(page, 'single.jpg');
  expectJpegSoi(single);
  expect(single.length).toBeGreaterThanOrEqual(200);
  expect(single.length).toBeLessThanOrEqual(600);
  await expect(sharp(single).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 64, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(single, 8, 32), [220, 36, 34]);
  expectRgbClose(await pixel(single, 48, 48), [32, 120, 208]);
  expectWhite(await pixel(single, 48, 16));
});

test('ico-to-jpg refusals: non-ICO bytes named .ico are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes without an ICONDIR header (reserved 0 / type 1 / count > 0) are refused as unreadable.
  await page.goto('/image-tools/ico-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.ico', mimeType: 'image/x-icon', buffer: Buffer.from('not an ico at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.jpg/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the generic workspace, which stays hidden until a file is chosen, so the workflow's
  // minimum-files guard is UI-unreachable here and no live no-file assertion is made (the landing
  // quotes only reachable refusals).
  await page.goto('/app/ico-to-jpg/');
  await expect(runButton(page)).toBeHidden();
});

test('ico-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/ico-to-jpg/');
    await expectPublicGuide(page);
    await expect(page.locator('.ij-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ico-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ico-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ij-steps')).toHaveCount(0);
});
