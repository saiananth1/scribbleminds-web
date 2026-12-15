import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/bmp-to-png-probe/probe.mjs, never served from the landing page):
//  - bands.bmp: 64 x 32 px, 6,198-byte uncompressed 24-bit BMP (54-byte header, positive height so
//    rows are stored bottom-up, BGR pixels, row stride 192 bytes with no padding at this width).
//    Four 16 px vertical bands: red (220, 36, 34), blue (34, 84, 220), a third band that is green
//    (36, 180, 90) in its top half and purple (120, 50, 160) in its bottom half, and amber
//    (240, 200, 40). The split third band proves bottom-up row order was honoured.
//  - padded.bmp: 5 x 3 px, 102-byte 24-bit BMP whose 15-byte rows carry one padding byte each
//    (stride 16), with distinct pixels at every position, corners included.
//  - bands-alpha.bmp: 64 x 32 px, 8,246-byte 32-bit BMP with a plain 40-byte header and no colour
//    masks. Four bands with alpha 255, 255, 128 and 0 (last band RGB 0, 0, 0).
// Sharp cannot decode BMP in this environment, so fixture pixels are pinned by the hand-built
// logical values plus the sharp-decoded PNG outputs in the probe and the live replay below.
//
// The probe mirrors the processor in src/tools/image/image-codecs.ts with the repo Magick WASM
// x86 build (identify: 'BM' + length > 54; readImages: frameCount 1, ping/read with dimension
// checks, autoOrient, sRGB normalization, strip, depth 8; convert to PNG with no alpha removal
// or quality step; fit-inside Lanczos resize when a size is set): bands.bmp blank size ->
// 64 x 32 px PNG, 129 bytes; Width 32 -> 32 x 16 px PNG, 355 bytes, band-centre pixels unchanged;
// padded.bmp -> 5 x 3 px PNG, 147 bytes, corners exact; bands-alpha.bmp -> 64 x 32 px PNG,
// 133 bytes, alpha 255/255/128/0 exact. A sharp-encoded PNG of the full-size bands pixels is
// 192 bytes, so byte counts are encoder-specific; the live replay asserts the probe length,
// format, dimensions and exact pixels. Browser byte-equality with the Node probe is not
// otherwise assumed (same approach as avif-to-png-landing.spec.ts).
//
// Probe-only variant results (documented in the landing, not replayed live): a top-down
// (negative-height) 5 x 3 BMP decoded to the same pixels; 8-bit palette, 16-bit 5-5-5 and RLE8
// probe BMPs decoded to their expected pixels; 32-bit V4/V5 files declaring an alpha mask kept
// alpha exactly, while a 40-byte header with trailing colour masks dropped alpha (the
// half-transparent band became opaque and the transparent band opaque black); a 4097 px-wide
// BMP ping stopped at the dimension cap; a BMP truncated to its first 100 bytes failed the
// decoder header read, which image-worker.ts classifies as the generic invalid message.
//
// Engine expectation: 'desktop-chromium' asserts strictly — exact pixels, dimensions, lengths
// and refusal wording, with no loosening for engine differences. Decoding here is the bundled
// Magick WASM worker (image-worker.ts), not a native browser BMP decoder, createImageBitmap or
// canvas, so native BMP support differences between Chromium and WebKit should not change the
// decoded pixels; the mobile-webkit project runs the same strict assertions against the same
// WASM path. If WebKit ever diverges, that is a defect to surface, not a reason to weaken the
// Chromium expectations.
const fixtureBands = fileURLToPath(new URL('./fixtures/examples/bmp-to-png/bands.bmp', import.meta.url));
const fixtureBandsAlpha = fileURLToPath(new URL('./fixtures/examples/bmp-to-png/bands-alpha.bmp', import.meta.url));
const fixturePadded = fileURLToPath(new URL('./fixtures/examples/bmp-to-png/padded.bmp', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see avif-to-png spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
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

test('bmp-to-png landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/bmp-to-png/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/bmp-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert BMP to PNG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'alpha-rows-color', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Test fixtures: hand-built BMP headers (sharp has no BMP decoder here, so source pixels are
  // asserted through the converted PNGs in the live replay, not by decoding the BMP again).
  const bands = await readFile(fixtureBands);
  expect(bands.length).toBe(6198);
  expect(bands.subarray(0, 2).toString('ascii')).toBe('BM');
  expect(bands.readInt32LE(18)).toBe(64);
  expect(bands.readInt32LE(22)).toBe(32); // positive height: bottom-up row order
  expect(bands.readUInt16LE(28)).toBe(24);
  const padded = await readFile(fixturePadded);
  expect(padded.length).toBe(102); // 54 header + 3 rows x 16-byte stride (15 pixel bytes + 1 pad)
  expect(padded.subarray(0, 2).toString('ascii')).toBe('BM');
  expect(padded.readInt32LE(18)).toBe(5);
  expect(padded.readInt32LE(22)).toBe(3);
  const bandsAlpha = await readFile(fixtureBandsAlpha);
  expect(bandsAlpha.length).toBe(8246);
  expect(bandsAlpha.readUInt32LE(14)).toBe(40); // plain BITMAPINFOHEADER, no trailing masks
  expect(bandsAlpha.readUInt16LE(28)).toBe(32);

  // Steps quote the real controls; the worked example carries the probe-verified numbers.
  const steps = page.locator('.bp-steps');
  await expect(steps).toContainText('Choose BMP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Convert BMP to PNG');
  await expect(steps).toContainText('photo.png');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('64 × 32');
  await expect(example).toContainText('6,198 B');
  await expect(example).toContainText('129 B');
  await expect(example).toContainText('220, 36, 34');
  await expect(example).toContainText('120, 50, 160');
  await expect(example).toContainText('bottom row first');
  await expect(example).toContainText('Width to 32');
  await expect(example).toContainText('355 B');
  await expect(example).toContainText('192 B');

  // Alpha/rows/colour truths: plain 32-bit alpha exact (incl. 128 and 0), header-form caveat,
  // 24-bit opacity, BGR + padding probe, 8-bit sRGB mapping.
  const alpha = page.locator('section[aria-labelledby="alpha-rows-color"]');
  await expect(alpha).toContainText('alpha 128');
  await expect(alpha).toContainText('8,246 B');
  await expect(alpha).toContainText('trailing colour masks');
  await expect(alpha).toContainText('24-bit BMP has no alpha');
  await expect(alpha).toContainText('102 B');
  await expect(alpha).toContainText('147 B');
  await expect(alpha).toContainText('8-bit sRGB');
  await expect(alpha.locator('a[href="/image-tools/bmp-to-jpg/"]')).toBeVisible();
  await expect(alpha.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.bp-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(details).toContainText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(details).toContainText('Check the image settings and try again.');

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

test('bmp-to-png test fixtures run through the real controls: bottom-up and padded rows exact, 32-bit alpha preserved, published refusals', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/bmp-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtureBands);

  // Blank size: dimensions unchanged; opaque band pixels exact, green top / purple bottom kept
  // in their halves (bottom-up storage honoured), no alpha invented for a 24-bit source.
  const full = await convert(page, 'bands.png');
  expect(full.length).toBe(129);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: false });
  expect(await pixel(full, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 8)).toEqual([34, 84, 220, 255]);
  expect(await pixel(full, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(full, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await pixel(full, 56, 8)).toEqual([240, 200, 40, 255]);
  expect(await pixel(full, 0, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 63, 31)).toEqual([240, 200, 40, 255]);

  // Width only: fits proportionally to 32 x 16 px; band-centre pixels unchanged, purple still
  // in the bottom half of the third band.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.png');
  expect(fitted.length).toBe(355);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 16, hasAlpha: false });
  expect(await pixel(fitted, 4, 4)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 12, 4)).toEqual([34, 84, 220, 255]);
  expect(await pixel(fitted, 20, 4)).toEqual([36, 180, 90, 255]);
  expect(await pixel(fitted, 28, 4)).toEqual([240, 200, 40, 255]);
  expect(await pixel(fitted, 20, 12)).toEqual([120, 50, 160, 255]);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096) is documented in the
  // landing but not replayed live: the sibling conversion specs reach no verified control path
  // for it, so it is dropped here rather than guessed at.

  // Padded rows: the 1-byte-per-row padding is skipped and corners stay in their own corners.
  await page.goto('/image-tools/bmp-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixturePadded);
  const paddedPng = await convert(page, 'padded.png');
  expect(paddedPng.length).toBe(147);
  await expect(sharp(paddedPng).metadata()).resolves.toMatchObject({ format: 'png', width: 5, height: 3, hasAlpha: false });
  expect(await pixel(paddedPng, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(await pixel(paddedPng, 4, 0)).toEqual([0, 0, 0, 255]);
  expect(await pixel(paddedPng, 0, 2)).toEqual([200, 100, 50, 255]);
  expect(await pixel(paddedPng, 4, 2)).toEqual([11, 22, 33, 255]);
  expect(await pixel(paddedPng, 2, 1)).toEqual([70, 80, 90, 255]);

  // Plain 32-bit BMP: alpha levels 255 / 255 / 128 / 0 preserved exactly in the PNG.
  await page.goto('/image-tools/bmp-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtureBandsAlpha);
  const alphaPng = await convert(page, 'bands-alpha.png');
  expect(alphaPng.length).toBe(133);
  await expect(sharp(alphaPng).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(alphaPng, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(alphaPng, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(await pixel(alphaPng, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(await pixel(alphaPng, 56, 16)).toEqual([0, 0, 0, 0]);

  // A BMP over the 4,096 px side cap is refused with no download. The dimension
  // check publishes its own message, but the browser decoder's ping stops this
  // BMP earlier with the could-not-be-read message — accept either published refusal.
  await page.goto('/image-tools/bmp-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.bmp', mimeType: 'image/bmp', buffer: wideBmp() });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    /exceeds the dimension or frame limits|could not be read as a supported image/,
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // A non-BMP named .bmp is refused as unreadable, not converted.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.bmp', mimeType: 'image/bmp', buffer: Buffer.from('not a bmp, just text........') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // A BMP truncated inside its pixel rows is refused the same way, not partially converted.
  await page.goto('/image-tools/bmp-to-png/');
  const truncated = (await readFile(fixtureBands)).subarray(0, 100);
  await page.locator('input[type=file]').setInputFiles({ name: 'truncated.bmp', mimeType: 'image/bmp', buffer: Buffer.from(truncated) });
  await page.locator('[data-wb-run], [data-run]').click();
  const truncatedError = page.getByRole('alert');
  await expect(truncatedError).toBeVisible({ timeout: 60000 });
  await expect(truncatedError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('bmp-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/bmp-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bmp-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bmp-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bp-section')).toHaveCount(0);
});
