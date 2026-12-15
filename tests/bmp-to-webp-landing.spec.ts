import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/bmp-to-png-probe/probe.mjs, copied here as starting bytes;
// WebP outputs measured by .scratch/bmp-to-webp-probe/probe.mjs mirroring image-codecs.ts
// with the repo Magick WASM x86 build: identify 'BM' + length > 54; readImages frameCount 1,
// ping/read with dimension checks, autoOrient, ICC to sRGB / set sRGB, strip, depth 8;
// fit-inside Lanczos resize; WebP prepareOutput: quality = typed ?? 100, lossless define only
// when quality is undefined, method 3, no alpha removal):
//  - bands.bmp: 64 x 32 px, 6,198-byte uncompressed 24-bit BMP (54-byte header, positive height
//    so rows are stored bottom-up, BGR pixels). Four 16 px bands: red (220,36,34), blue
//    (34,84,220), a third band green (36,180,90) in its top half and purple (120,50,160) in its
//    bottom half, and amber (240,200,40). Blank size/quality -> 94-byte VP8L WebP, 64 x 32 px,
//    every pixel exact vs the logical BMP pixels (max difference 0, edges included). Width 32
//    blank -> 32 x 16 px, 170-byte VP8L, band centres unchanged. Typed quality 75 -> 130-byte
//    simple VP8 (no VP8X, no alpha) lossy WebP: interior centres within 2, mean abs diff 2.71,
//    maximum channel diff 78 on the band edges.
//  - bands-alpha.bmp: 64 x 32 px, 8,246-byte 32-bit BMP, plain 40-byte header, no colour masks.
//    Four bands with alpha 255, 255, 128 and 0 (last band RGB 0,0,0). Blank -> 78-byte VP8L,
//    alpha exact. Typed quality 75 -> 178-byte VP8X+ALPH+VP8 lossy WebP, alpha unchanged,
//    interiors within a few units, maximum channel diff 49.
//  - padded.bmp: 5 x 3 px, 102-byte 24-bit BMP with one padding byte per 15-byte row. Blank ->
//    118-byte VP8L in the probe, corners exact (documented in the landing, not replayed live).
// Sharp cannot decode BMP in this environment, so source pixels are pinned by the hand-built
// logical values plus sharp decoding of the WebP outputs (probe and live replay).
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, not native
// browser BMP/WebP decode (no createImageBitmap/Image path), so native BMP/WebP support does
// not gate the conversion result; it can only affect the in-page preview. The desktop-chromium
// project therefore asserts byte length and byte equality with the probe WebPs strictly. Other
// projects assert header, format, dimensions and pixels, but not the exact encoded byte count
// (recorded in the probe log as the one quantity not proven identical across runtimes), so
// Chromium assertions are never weakened.
const fixtureBands = fileURLToPath(new URL('./fixtures/examples/bmp-to-webp/bands.bmp', import.meta.url));
const publishedWebp = fileURLToPath(new URL('./fixtures/examples/bmp-to-webp/bands.webp', import.meta.url));
const fixtureBandsAlpha = fileURLToPath(new URL('./fixtures/examples/bmp-to-webp/bands-alpha.bmp', import.meta.url));
const publishedAlphaWebp = fileURLToPath(new URL('./fixtures/examples/bmp-to-webp/bands-alpha.webp', import.meta.url));
const fixturePadded = fileURLToPath(new URL('./fixtures/examples/bmp-to-webp/padded.bmp', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Logical (hand-built) pixels for bands.bmp as RGBA raw, for whole-image lossy deviation.
function expectedBandsRaw() {
  const RED = [220, 36, 34, 255], BLUE = [34, 84, 220, 255], GREEN = [36, 180, 90, 255], PURPLE = [120, 50, 160, 255], AMBER = [240, 200, 40, 255];
  const raw = Buffer.alloc(64 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
    const c = x < 16 ? RED : x < 32 ? BLUE : x < 48 ? (y < 16 ? GREEN : PURPLE) : AMBER;
    raw.set(c, (y * 64 + x) * 4);
  }
  return raw;
}

function expectedAlphaRaw() {
  const bands = [[220, 36, 34, 255], [34, 84, 220, 255], [36, 180, 90, 128], [0, 0, 0, 0]];
  const raw = Buffer.alloc(64 * 32 * 4);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) raw.set(bands[Math.floor(x / 16)], (y * 64 + x) * 4);
  return raw;
}

async function diffVsExpected(expectedRaw: Buffer, out: Buffer) {
  const decoded = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(decoded.info.width * decoded.info.height * 4).toBe(expectedRaw.length);
  let max = 0, sum = 0, maxAlpha = 0;
  for (let i = 0; i < decoded.data.length; i++) {
    const diff = Math.abs(expectedRaw[i] - decoded.data[i]);
    if (diff > max) max = diff;
    sum += diff;
    if (i % 4 === 3 && diff > maxAlpha) maxAlpha = diff;
  }
  return { max, mean: sum / decoded.data.length, maxAlpha };
}

function expectPixelClose(actual: number[], expected: number[], tolerance: number) {
  for (let channel = 0; channel < 4; channel++) {
    expect(Math.abs(actual[channel] - expected[channel]), `channel ${channel}`).toBeLessThanOrEqual(tolerance);
  }
}

// This slug is a BrowserWorkflow tool, so the run button carries [data-run] and the label
// "Convert BMP to WebP"; [data-wb-run] is the WorkbenchWorkflow selector and does not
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

// A full pixel array for a 4097 x 4 all-white 24-bit BMP, so the ping itself reports the
// over-cap width (as in the probe) instead of failing on truncated pixel data first.
function wideBmp() {
  const width = 4097;
  const height = 4;
  const stride = Math.floor((24 * width + 31) / 32) * 4;
  const buffer = Buffer.alloc(54 + stride * height, 255);
  buffer.write('BM', 0, 'ascii');
  buffer.writeUInt32LE(buffer.length, 2);
  buffer.writeUInt32LE(54, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(height, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(24, 28);
  buffer.writeUInt32LE(2835, 38);
  buffer.writeUInt32LE(2835, 42);
  return buffer;
}

test('bmp-to-webp landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/bmp-to-webp/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/bmp-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert BMP to WebP', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'quality-alpha', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.bw-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Fixtures: hand-built BMP headers (sharp has no BMP decoder here, so source pixels are
  // asserted through the converted WebPs in the live replay, not by decoding the BMP again).
  const bands = await readFile(fixtureBands);
  expect(bands.length).toBe(6198);
  expect(bands.subarray(0, 2).toString('ascii')).toBe('BM');
  expect(bands.readInt32LE(18)).toBe(64);
  expect(bands.readInt32LE(22)).toBe(32); // positive height: bottom-up row order
  expect(bands.readUInt16LE(28)).toBe(24);
  const bandsAlpha = await readFile(fixtureBandsAlpha);
  expect(bandsAlpha.length).toBe(8246);
  expect(bandsAlpha.readUInt32LE(14)).toBe(40); // plain BITMAPINFOHEADER, no trailing masks
  expect(bandsAlpha.readUInt16LE(28)).toBe(32);
  const padded = await readFile(fixturePadded);
  expect(padded.length).toBe(102); // 54 header + 3 rows x 16-byte stride (15 pixel bytes + 1 pad)
  expect(padded.readInt32LE(18)).toBe(5);
  expect(padded.readInt32LE(22)).toBe(3);

  // The published lossless WebPs really are the probe outputs for the two band files.
  const webpBytes = await readFile(publishedWebp);
  expect(webpBytes.length).toBe(94);
  expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(webpBytes.subarray(12, 16).toString('ascii')).toBe('VP8L'); // lossless chunk
  await expect(sharp(webpBytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: false });
  expect(await pixel(webpBytes, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(webpBytes, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(webpBytes, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await diffVsExpected(expectedBandsRaw(), webpBytes)).toEqual({ max: 0, mean: 0, maxAlpha: 0 });

  const alphaWebpBytes = await readFile(publishedAlphaWebp);
  expect(alphaWebpBytes.length).toBe(78);
  expect(alphaWebpBytes.subarray(12, 16).toString('ascii')).toBe('VP8L');
  await expect(sharp(alphaWebpBytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(alphaWebpBytes, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(await pixel(alphaWebpBytes, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await diffVsExpected(expectedAlphaRaw(), alphaWebpBytes)).toEqual({ max: 0, mean: 0, maxAlpha: 0 });

  // Steps quote the real controls; blank quality is lossless, any typed value is lossy.
  const steps = page.locator('.bw-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose BMP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('lossless');
  await expect(steps).toContainText('including 100');
  await expect(steps).toContainText('Convert BMP to WebP');
  await expect(steps).toContainText('photo.webp');

  // Worked example carries the probe-verified dimensions, bytes, chunks and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('6,198');
  await expect(worked).toContainText('94-byte WebP');
  await expect(worked).toContainText('VP8L');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('120, 50, 160');
  await expect(worked).toContainText('bottom row first');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('170 bytes');
  await expect(worked).toContainText('Quality set to 75');
  await expect(worked).toContainText('130 bytes');
  await expect(worked).toContainText('up to 78');

  // Quality/alpha section: blank means lossless, typed (even 100) means lossy, alpha kept, PNG sibling.
  const qualityAlpha = page.locator('section[aria-labelledby="quality-alpha"]');
  await expect(qualityAlpha).toContainText('typed 100 is still the lossy encoder');
  await expect(qualityAlpha).toContainText('142 bytes');
  await expect(qualityAlpha).toContainText('alpha 128');
  await expect(qualityAlpha).toContainText('8,246');
  await expect(qualityAlpha).toContainText('trailing colour masks');
  await expect(qualityAlpha).toContainText('8-bit sRGB');
  await expect(page.locator('a[href="/image-tools/bmp-to-png/"]').first()).toBeVisible();

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.bw-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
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

test('bmp-to-webp test fixtures run through the real controls: lossless WebP exact at full size and fitted width, typed quality is lossy within probe tolerance, 32-bit alpha preserved', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/bmp-to-webp/');
  await page.locator('input[type=file]').setInputFiles(fixtureBands);

  // Defaults (size and quality blank): lossless VP8L, dimensions unchanged, every pixel exact,
  // green top / purple bottom kept (bottom-up storage honoured), no alpha invented.
  const full = await convert(page, 'bands.webp');
  expect(full.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(full.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(full.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(94);
    expect(full.equals(await readFile(publishedWebp))).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: false });
  expect(await pixel(full, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 8)).toEqual([34, 84, 220, 255]);
  expect(await pixel(full, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(full, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await pixel(full, 56, 8)).toEqual([240, 200, 40, 255]);
  expect(await pixel(full, 15, 16)).toEqual([220, 36, 34, 255]); // band edge stays exact losslessly
  expect(await diffVsExpected(expectedBandsRaw(), full)).toEqual({ max: 0, mean: 0, maxAlpha: 0 });

  // Width only (quality still blank): fits proportionally to 32 x 16 px, centres intact,
  // still VP8L.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.webp');
  expect(fitted.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) expect(fitted.length).toBe(170);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 32, height: 16, hasAlpha: false });
  expect(await pixel(fitted, 4, 4)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 12, 4)).toEqual([34, 84, 220, 255]);
  expect(await pixel(fitted, 20, 4)).toEqual([36, 180, 90, 255]);
  expect(await pixel(fitted, 28, 4)).toEqual([240, 200, 40, 255]);
  expect(await pixel(fitted, 20, 12)).toEqual([120, 50, 160, 255]);

  // Typed quality 75 on the opaque file: simple lossy 'VP8 ' chunk (no VP8X, no alpha).
  // Assert the probe-proven tolerance, not exact lossy bytes: interior centres within 2,
  // whole-image maximum difference at most 78 (band edges), mean about 2.71.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByLabel(/WebP quality/i).fill('75');
  const lossy = await convert(page, 'bands.webp');
  expect(lossy.subarray(12, 16).toString('ascii')).toBe('VP8 ');
  if (isChromium) expect(lossy.length).toBe(130);
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: false });
  expectPixelClose(await pixel(lossy, 8, 8), [220, 36, 34, 255], 2);
  expectPixelClose(await pixel(lossy, 24, 8), [34, 84, 220, 255], 2);
  expectPixelClose(await pixel(lossy, 40, 8), [36, 180, 90, 255], 2);
  expectPixelClose(await pixel(lossy, 40, 24), [120, 50, 160, 255], 2);
  expectPixelClose(await pixel(lossy, 56, 8), [240, 200, 40, 255], 2);
  const lossyDiff = await diffVsExpected(expectedBandsRaw(), lossy);
  expect(lossyDiff.maxAlpha).toBe(0);
  expect(lossyDiff.max).toBeLessThanOrEqual(78);
  expect(lossyDiff.mean).toBeLessThanOrEqual(2.71);

  // Plain 32-bit BMP, quality blank again: VP8L with alpha 255 / 255 / 128 / 0 exact.
  await page.goto('/image-tools/bmp-to-webp/');
  await page.locator('input[type=file]').setInputFiles(fixtureBandsAlpha);
  const alphaFull = await convert(page, 'bands-alpha.webp');
  expect(alphaFull.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) {
    expect(alphaFull.length).toBe(78);
    expect(alphaFull.equals(await readFile(publishedAlphaWebp))).toBe(true);
  }
  await expect(sharp(alphaFull).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(alphaFull, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(alphaFull, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(await pixel(alphaFull, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(await pixel(alphaFull, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await diffVsExpected(expectedAlphaRaw(), alphaFull)).toEqual({ max: 0, mean: 0, maxAlpha: 0 });

  // Typed quality 75 on the alpha file switches to the extended container: VP8X header,
  // alpha unchanged, interiors within a few units, maximum difference 49 (probe).
  await page.getByLabel(/WebP quality/i).fill('75');
  const alphaLossy = await convert(page, 'bands-alpha.webp');
  expect(alphaLossy.subarray(12, 16).toString('ascii')).toBe('VP8X');
  if (isChromium) expect(alphaLossy.length).toBe(178);
  await expect(sharp(alphaLossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expectPixelClose(await pixel(alphaLossy, 8, 16), [220, 36, 34, 255], 3);
  expectPixelClose(await pixel(alphaLossy, 24, 16), [34, 84, 220, 255], 3);
  expectPixelClose(await pixel(alphaLossy, 40, 16), [36, 180, 90, 128], 3);
  expect((await pixel(alphaLossy, 40, 16))[3]).toBe(128);
  expect((await pixel(alphaLossy, 56, 16))[3]).toBe(0);
  const alphaLossyDiff = await diffVsExpected(expectedAlphaRaw(), alphaLossy);
  expect(alphaLossyDiff.maxAlpha).toBe(0);
  expect(alphaLossyDiff.max).toBeLessThanOrEqual(49);
});

test('bmp-to-webp refusals: non-BMP bytes, an over-cap BMP and a truncated BMP are refused with no download', async ({ page }) => {
  test.setTimeout(240_000);

  // A non-BMP named .bmp is refused as unreadable, not converted.
  await page.goto('/image-tools/bmp-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.bmp', mimeType: 'image/bmp', buffer: Buffer.from('not a bmp, just text........') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // A BMP over the 4,096 px side cap is refused with no download. The dimension
  // check publishes its own message, but the decoder ping can stop this BMP
  // earlier with the could-not-be-read message — accept either published refusal.
  await page.goto('/image-tools/bmp-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.bmp', mimeType: 'image/bmp', buffer: wideBmp() });
  await runButton(page).click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 120_000 });
  await expect(wideError).toHaveText(
    /exceeds the dimension or frame limits|could not be read as a supported image/,
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // A BMP truncated inside its pixel rows is refused the same way, not partially converted.
  await page.goto('/image-tools/bmp-to-webp/');
  const truncated = (await readFile(fixtureBands)).subarray(0, 100);
  await page.locator('input[type=file]').setInputFiles({ name: 'truncated.bmp', mimeType: 'image/bmp', buffer: Buffer.from(truncated) });
  await runButton(page).click();
  const truncatedError = page.getByRole('alert');
  await expect(truncatedError).toBeVisible({ timeout: 120_000 });
  await expect(truncatedError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/bmp-to-webp/');
  await expect(runButton(page)).toBeHidden();
});

test('bmp-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/bmp-to-webp/');
    await expectPublicGuide(page);
    await expect(page.locator('.bw-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bmp-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bmp-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bw-steps')).toHaveCount(0);
});
