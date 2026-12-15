import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/ico-to-webp-probe/probe.mjs: ICONDIR header reserved 0,
// type 1, count 2; entry 0 is a 108-byte PNG at offset 38, 16 x 16 px solid teal
// 20, 180, 170, 255; entry 1 is a 198-byte PNG at offset 146, 64 x 32 px, four 16 px bands --
// opaque magenta 200, 30, 160, 255; opaque blue 30, 150, 220, 255; half-transparent amber
// 240, 180, 30, 128; fully transparent 0, 0, 0, 0; total ICO 344 bytes). The published
// icon.webp beside it is the code-equivalent Node probe output (repo @imagemagick/magick-wasm
// x86 build, following image-codecs.ts: identify ICO header, largestIcoEntry frameIndex with
// frameCount 1, autoOrient, sRGB handling, strip, depth 8; WebP prepareOutput with quality
// blank sets quality 100, lossless define true, method 3, and no alpha removal): RIFF/WEBP,
// VP8L chunk, 78 bytes, 64 x 32 px -- the second entry's size, not the first's -- and every
// decoded pixel identical to the decoded large PNG entry (maximum channel difference 0,
// edges included). Reversing the entry order and a single-entry ICO both gave the identical
// 78-byte output in the probe; two equal-area 32 x 32 px entries decoded as the first entry.
// Width 32 with quality blank gave 32 x 16 px, 120 bytes in the same probe, with the
// transparent centre still at alpha 0. Typing quality 75 (lossless off, method 3) gave a
// 184-byte VP8X lossy WebP: alpha unchanged everywhere in the probe, sampled interior centres
// within 3 units, and a maximum channel difference of 64 concentrated on the sharp band edges.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, not native
// browser ICO decode (no createImageBitmap/Image path), so native ICO support does not gate
// the conversion result; it can only affect the in-page preview. The desktop-chromium project
// therefore asserts byte length and byte equality with the probe WebP strictly. Other projects
// assert header, format, dimensions and pixels, but not the exact encoded byte count (recorded
// in the probe log as the one quantity not proven identical across runtimes), so Chromium
// assertions are never weakened.
const fixtureIco = fileURLToPath(new URL('./fixtures/examples/ico-to-webp/icon.ico', import.meta.url));
const publishedWebp = fileURLToPath(new URL('./fixtures/examples/ico-to-webp/icon.webp', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Mirror of largestIcoEntry in src/tools/image/image-codecs.ts, used to prove from the
// fixture's own directory bytes which entry the tool decodes.
function largestIcoEntry(bytes: Uint8Array): number {
  if (bytes.length < 8) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  if (count < 1 || 6 + count * 16 > bytes.length) return 0;
  let best = 0;
  let bestArea = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    const area = (bytes[offset] || 256) * (bytes[offset + 1] || 256);
    if (area > bestArea) {
      bestArea = area;
      best = index;
    }
  }
  return best;
}

interface IcoEntry {
  index: number;
  widthByte: number;
  heightByte: number;
  planes: number;
  bitCount: number;
  size: number;
  offset: number;
  area: number;
}

function parseIcoDir(bytes: Buffer): { reserved: number; type: number; count: number; entries: IcoEntry[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  const entries: IcoEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    entries.push({
      index,
      widthByte: bytes[offset],
      heightByte: bytes[offset + 1],
      planes: view.getUint16(offset + 4, true),
      bitCount: view.getUint16(offset + 6, true),
      size: view.getUint32(offset + 8, true),
      offset: view.getUint32(offset + 12, true),
      area: (bytes[offset] || 256) * (bytes[offset + 1] || 256),
    });
  }
  return { reserved: view.getUint16(0, true), type: view.getUint16(2, true), count, entries };
}

function entryPayload(bytes: Buffer, entry: IcoEntry): Buffer {
  return bytes.subarray(entry.offset, entry.offset + entry.size);
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function maxChannelDiff(a: Buffer, b: Buffer) {
  const left = await sharp(a).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const right = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(right.info.width).toBe(left.info.width);
  expect(right.info.height).toBe(left.info.height);
  let max = 0;
  let maxAlpha = 0;
  for (let i = 0; i < left.data.length; i++) {
    const diff = Math.abs(left.data[i] - right.data[i]);
    if (diff > max) max = diff;
    if (i % 4 === 3 && diff > maxAlpha) maxAlpha = diff;
  }
  return { max, maxAlpha };
}

function expectPixelClose(actual: number[], expected: number[], tolerance: number) {
  for (let channel = 0; channel < 4; channel++) {
    expect(Math.abs(actual[channel] - expected[channel]), `channel ${channel}`).toBeLessThanOrEqual(tolerance);
  }
}

// This slug is a BrowserWorkflow tool, so the run button carries [data-run] and the label
// "Convert ICO to WebP"; [data-wb-run] is the WorkbenchWorkflow selector and does not
// exist on this page. The locator therefore accepts either attribute.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('ico-to-webp landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/ico-to-webp/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/ico-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert ICO to WebP', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'entry-and-quality', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.iw-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture pair really is the 344-byte two-entry ICO and its 78-byte lossless WebP.
  const icoBytes = await readFile(fixtureIco);
  const webpBytes = await readFile(publishedWebp);
  expect(icoBytes.length).toBe(344);
  const dir = parseIcoDir(icoBytes);
  expect(dir).toMatchObject({ reserved: 0, type: 1, count: 2 });
  expect(dir.entries).toHaveLength(2);
  expect(dir.entries[0]).toMatchObject({ index: 0, widthByte: 16, heightByte: 16, planes: 1, bitCount: 32, size: 108, offset: 38, area: 256 });
  expect(dir.entries[1]).toMatchObject({ index: 1, widthByte: 64, heightByte: 32, planes: 1, bitCount: 32, size: 198, offset: 146, area: 2048 });
  // The code's own rule, mirrored above, selects entry 1: area 2048 beats 256.
  expect(largestIcoEntry(icoBytes)).toBe(1);

  const smallPng = entryPayload(icoBytes, dir.entries[0]);
  const largePng = entryPayload(icoBytes, dir.entries[1]);
  expect(smallPng.length).toBe(108);
  expect(largePng.length).toBe(198);
  for (const payload of [smallPng, largePng]) {
    expect(payload.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  await expect(sharp(smallPng).metadata()).resolves.toMatchObject({ width: 16, height: 16, hasAlpha: true, mediaType: 'image/png' });
  expect(await pixel(smallPng, 8, 8)).toEqual([20, 180, 170, 255]);
  await expect(sharp(largePng).metadata()).resolves.toMatchObject({ width: 64, height: 32, hasAlpha: true, mediaType: 'image/png' });
  expect(await pixel(largePng, 8, 16)).toEqual([200, 30, 160, 255]);
  expect(await pixel(largePng, 24, 16)).toEqual([30, 150, 220, 255]);
  expect(await pixel(largePng, 40, 16)).toEqual([240, 180, 30, 128]);
  expect(await pixel(largePng, 56, 16)).toEqual([0, 0, 0, 0]);

  expect(webpBytes.length).toBe(78);
  expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(webpBytes.subarray(12, 16).toString('ascii')).toBe('VP8L'); // lossless chunk
  await expect(sharp(webpBytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(webpBytes, 8, 16)).toEqual([200, 30, 160, 255]);
  expect(await pixel(webpBytes, 24, 16)).toEqual([30, 150, 220, 255]);
  expect(await pixel(webpBytes, 40, 16)).toEqual([240, 180, 30, 128]);
  expect(await pixel(webpBytes, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(webpBytes, 15, 16)).toEqual([200, 30, 160, 255]); // band edge, lossless
  expect(await pixel(webpBytes, 48, 16)).toEqual([0, 0, 0, 0]);
  expect(await maxChannelDiff(largePng, webpBytes)).toEqual({ max: 0, maxAlpha: 0 });

  // Steps quote the real controls; blank quality is lossless, any typed value is lossy.
  const steps = page.locator('.iw-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose ICO');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('lossless');
  await expect(steps).toContainText('including 100');
  await expect(steps).toContainText('Convert ICO to WebP');
  await expect(steps).toContainText('icon.webp');

  // Worked example carries the probe-verified entries, dimensions, bytes, chunks and pixels.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('344-byte ICO');
  await expect(worked).toContainText('16 × 16');
  await expect(worked).toContainText('108-byte');
  await expect(worked).toContainText('198-byte');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('78-byte WebP');
  await expect(worked).toContainText('VP8L');
  await expect(worked).toContainText('20, 180, 170, 255');
  await expect(worked).toContainText('200, 30, 160, 255');
  await expect(worked).toContainText('240, 180, 30, 128');
  await expect(worked).toContainText('0, 0, 0, 0');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('120 bytes');
  await expect(worked).toContainText('Quality set to 75');
  await expect(worked).toContainText('184 bytes');
  await expect(worked).toContainText('VP8X');
  await expect(worked).toContainText('up to 64');

  // Entry/quality section: largest area wins (0 counts as 256), first wins a tie, blank means
  // lossless and typed (even 100) means lossy, alpha kept, PNG sibling linked.
  const entryQuality = page.locator('section[aria-labelledby="entry-and-quality"]');
  await expect(entryQuality).toContainText('0 counts as 256');
  await expect(entryQuality).toContainText('first one listed wins');
  await expect(entryQuality).toContainText('typed 100 is still the lossy');
  await expect(entryQuality).toContainText('alpha 128');
  await expect(entryQuality).toContainText('8-bit sRGB');
  await expect(page.locator('a[href="/image-tools/ico-to-png/"]').first()).toBeVisible();

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.iw-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

  // Visible FAQs and structured data align 1:1 (6 generated questions for this pair).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('ico-to-webp test fixture runs through the real controls: lossless WebP exact at full size and fitted width, typed quality is lossy within probe tolerance', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  const icoBytes = await readFile(fixtureIco);
  const largePng = entryPayload(icoBytes, parseIcoDir(icoBytes).entries[1]);
  await page.goto('/image-tools/ico-to-webp/');
  await page.locator('input[type=file]').setInputFiles(fixtureIco);

  // Defaults (size and quality blank): the 64 x 32 px second entry decodes, not the 16 x 16 px
  // first entry. Lossless VP8L, dimensions of the large entry unchanged, every pixel exact.
  const full = await convert(page, 'icon.webp');
  expect(full.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(full.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(full.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(78);
    expect(full.equals(await readFile(publishedWebp))).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(full, 8, 16)).toEqual([200, 30, 160, 255]);
  expect(await pixel(full, 24, 16)).toEqual([30, 150, 220, 255]);
  expect(await pixel(full, 40, 16)).toEqual([240, 180, 30, 128]);
  expect(await pixel(full, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 15, 16)).toEqual([200, 30, 160, 255]); // band edge stays exact losslessly
  expect(await pixel(full, 48, 16)).toEqual([0, 0, 0, 0]);
  expect(await maxChannelDiff(largePng, full)).toEqual({ max: 0, maxAlpha: 0 });

  // Width only (quality still blank): fits proportionally to 32 x 16 px, alpha centres intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'icon.webp');
  expect(fitted.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) expect(fitted.length).toBe(120);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 32, height: 16, hasAlpha: true });
  expect(await pixel(fitted, 4, 8)).toEqual([200, 30, 160, 255]);
  expect(await pixel(fitted, 12, 8)).toEqual([30, 150, 220, 255]);
  expect(await pixel(fitted, 20, 8)).toEqual([240, 180, 30, 128]);
  expect((await pixel(fitted, 28, 8))[3]).toBe(0); // transparent centre: alpha 0 (RGB is invisible under alpha 0)

  // Typed quality 75: lossy VP8X. Assert the probe-proven tolerance, not exact lossy bytes:
  // sampled interior centres within 3 units per channel, alpha unchanged, whole-image maximum
  // channel difference at most 64 (the measured probe maximum, on the band edges).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByLabel(/WebP quality/i).fill('75');
  const lossy = await convert(page, 'icon.webp');
  expect(lossy.subarray(12, 16).toString('ascii')).toBe('VP8X');
  if (isChromium) expect(lossy.length).toBe(184);
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expectPixelClose(await pixel(lossy, 8, 16), [200, 30, 160, 255], 3);
  expectPixelClose(await pixel(lossy, 24, 16), [30, 150, 220, 255], 3);
  expectPixelClose(await pixel(lossy, 40, 16), [240, 180, 30, 128], 3);
  expect((await pixel(lossy, 40, 16))[3]).toBe(128);
  expect((await pixel(lossy, 56, 16))[3]).toBe(0);
  const lossyDiff = await maxChannelDiff(largePng, lossy);
  expect(lossyDiff.maxAlpha).toBe(0);
  expect(lossyDiff.max).toBeLessThanOrEqual(64);
});

test('ico-to-webp refusals: non-ICO bytes and a cursor-typed header are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes that are not an ICO at all are refused as unreadable, not converted.
  await page.goto('/image-tools/ico-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.ico', mimeType: 'image/x-icon', buffer: Buffer.from('not an ico file at all') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // An ICONDIR whose type is 2 (a cursor file, not an icon) also fails the identifier's
  // reserved-0/type-1/count-above-0 gate and is refused the same way, before decoding.
  const cursorHeader = Buffer.alloc(22);
  cursorHeader.writeUInt16LE(0, 0);
  cursorHeader.writeUInt16LE(2, 2); // cursor type, not icon type 1
  cursorHeader.writeUInt16LE(1, 4);
  await page.goto('/image-tools/ico-to-webp/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'pointer.ico',
    mimeType: 'image/x-icon',
    buffer: cursorHeader,
  });
  await runButton(page).click();
  const cursorError = page.getByRole('alert');
  await expect(cursorError).toBeVisible({ timeout: 120_000 });
  await expect(cursorError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/ico-to-webp/');
  await expect(runButton(page)).toBeHidden();
});

test('ico-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/ico-to-webp/');
    await expectPublicGuide(page);
    await expect(page.locator('.iw-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ico-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ico-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.iw-steps')).toHaveCount(0);
});
