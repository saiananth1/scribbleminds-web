import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-written, copied as starting bytes from the svg-to-png set and asserted by
// .scratch/svg-to-webp-probe/probe.mjs): bands-*.svg and width-only.svg share one artwork —
// red (220,36,34) x0-16, blue (34,84,220) x16-32, green (36,180,90) at fill-opacity 0.5 x32-48,
// nothing x48-64 — over viewBox 64x32, differing only in the declared root size: bands-viewbox.svg
// (viewBox only -> 64x32), bands-attrs.svg (width 32 / height 16 -> 32x16, attrs win),
// bands-percent.svg (100% -> viewBox fallback 64x32), width-only.svg (width 48 only -> 48x32,
// height side falls back per-side and the artwork letterboxes inside 48x32). text.svg is a
// viewBox-only 64x32 <text>H</text>; external.svg is viewBox-only with a red rect over the left
// half and an https <image> over the right half.
//
// The shipped path is src/tools/image/process-image.ts rasterizeSvg(): it computes the raster size
// per side from the tag (bare/px width-height, else that side's viewBox value; % and missing fall
// back, other units refuse), rewrites the root size to those px, renders via browser Image+canvas,
// then the Magick worker re-encodes the canvas PNG. The WebP branch in image-codecs.ts sets
// quality = typed ?? 100, lossless only when the quality field is blank, method 3 — so blank is
// VP8L lossless and ANY typed quality (even 100) is lossy VP8X. The probe mirrors that size logic
// exactly and the Magick stage with the repo WASM x86 build, rendering probe rasters with librsvg
// (sharp). Verified probe results: viewBox-only -> 64x32 WebP (78 B, VP8L, every pixel exact vs the
// raster), attrs -> 32x16 (74 B, VP8L), percent -> 64x32 (78 B), width-only -> 48x32 (80 B) with
// transparent letterbox rows; typed Width 32 with blank quality -> 32x16 (114 B, VP8L); typed
// quality 75 -> 64x32 (176 B, VP8X), band centres within 1 per channel of the raster but hard band
// edges off by up to 50 (mean 3.630 over opaque pixels); typed quality 100 -> still VP8X (184 B,
// max 49, mean 3.052). Lossy transparent pixels keep alpha 0 but not their RGB (probe 0,0,2,0).
//
// Equivalence limits (why some live asserts are not exact): the browser renders through canvas
// (premultiplied) instead of librsvg, so the half-transparent green sample can land a step or two
// off the probe's (35,179,89,128) — asserted within +/-2 of its declared (36,180,90,128) below,
// never exact. Text glyphs depend on the device font, so the text fixture asserts only that dark
// opaque glyph pixels exist in its region (probe: 68). Final WebP byte counts are encoder- and
// canvas-dependent, so they are not asserted live; dimensions, format, chunk type, alpha and
// flat-colour pixels are. Engine expectation: desktop-chromium and mobile-webkit run the same
// asserts against the same canvas+WASM path (svg-to-webp has no native-decoder split); any
// divergence is a defect to surface, not a reason to loosen the Chromium expectations — the only
// tolerances are the documented +/-2 on the half-transparent sample, the measured q75 centre
// tolerance, alpha-only checks where lossy/resized RGB under alpha 0 is not preserved, and the
// glyph-presence scan.
const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/examples/svg-to-webp/${name}`, import.meta.url));
const bandsViewBox = fixture('bands-viewbox.svg');
const bandsAttrs = fixture('bands-attrs.svg');
const bandsPercent = fixture('bands-percent.svg');
const widthOnly = fixture('width-only.svg');
const textFixture = fixture('text.svg');
const externalFixture = fixture('external.svg');

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

function chunkType(buffer: Buffer) {
  return buffer.subarray(12, 16).toString('ascii');
}

// The half-transparent green nominally declares rgb(36,180,90) at alpha 128; premultiplied
// rounding in the canvas (and librsvg probe, which measured 35,179,89,128) can shift a channel
// by a step. Assert within 2 per channel rather than an exact engine-specific value.
async function expectSemiGreen(buffer: Buffer, x: number, y: number) {
  const [r, g, b, a] = await pixel(buffer, x, y);
  expect(Math.abs(r - 36)).toBeLessThanOrEqual(2);
  expect(Math.abs(g - 180)).toBeLessThanOrEqual(2);
  expect(Math.abs(b - 90)).toBeLessThanOrEqual(2);
  expect(Math.abs(a - 128)).toBeLessThanOrEqual(2);
}

// JPEG-style flat-centre tolerance for typed lossy quality: probe q75 band centres were within
// 1 per channel of the raster (canvas adds at most a step or two on the semi sample). Centre
// samples only — hard edges are where the probe measured deviations up to 50, so they are
// deliberately not sampled at typed quality.
async function expectWithin(buffer: Buffer, x: number, y: number, expected: number[], tol: number) {
  const got = await pixel(buffer, x, y);
  for (let c = 0; c < 4; c++) {
    expect(Math.abs(got[c] - expected[c]), `pixel ${x},${y}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(tol);
  }
}

async function darkGlyphPixels(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let y = 2; y < 30; y++) {
    for (let x = 4; x < 44; x++) {
      const offset = (y * info.width + x) * info.channels;
      if (data[offset + 3] > 200 && data[offset] < 128 && data[offset + 1] < 128 && data[offset + 2] < 128) count++;
    }
  }
  return count;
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

const INVALID = 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.';
const DIMENSIONS = 'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.';

test('svg-to-webp landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/svg-to-webp/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/svg-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert SVG to WebP', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'sizing', 'worked-example', 'quality-alpha-links', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The fixtures themselves: root-tag sizing declarations matching the probe cases.
  const rootTag = async (path: string) => (await readFile(path, 'utf8')).match(/<svg\b[^>]*>/)![0];
  expect(await rootTag(bandsViewBox)).toContain('viewBox="0 0 64 32"');
  expect(await rootTag(bandsViewBox)).not.toMatch(/\swidth=/);
  expect(await rootTag(bandsAttrs)).toContain('width="32"');
  expect(await rootTag(bandsAttrs)).toContain('height="16"');
  expect(await rootTag(bandsAttrs)).toContain('viewBox="0 0 64 32"');
  expect(await rootTag(bandsPercent)).toContain('width="100%"');
  expect(await rootTag(bandsPercent)).toContain('height="100%"');
  expect(await rootTag(widthOnly)).toContain('width="48"');
  expect(await rootTag(widthOnly)).not.toMatch(/\sheight=/);
  expect(await rootTag(widthOnly)).toContain('viewBox="0 0 64 32"');
  expect(await readFile(textFixture, 'utf8')).toContain('<text');
  expect(await readFile(externalFixture, 'utf8')).toContain('https://example.invalid/logo.png');

  // Steps quote the real controls.
  const steps = page.locator('.sw-steps');
  await expect(steps).toContainText('Choose SVG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('Convert SVG to WebP');
  await expect(steps).toContainText('logo.webp');

  // Sizing honesty: per-side table with the probe-verified cases.
  const sizing = page.locator('section[aria-labelledby="sizing"]');
  await expect(sizing).toContainText('64 × 32 px');
  await expect(sizing).toContainText('32 × 16 px');
  await expect(sizing).toContainText('48 × 32 px');
  await expect(sizing).toContainText('48 × 15 px');
  await expect(sizing).toContainText('25mm');
  await expect(sizing).toContainText('Refused');
  await expect(sizing).toContainText('no density or DPI step');

  // Worked example carries the probe-verified lossless/lossy distinction.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('64 × 32');
  await expect(example).toContainText('VP8L');
  await expect(example).toContainText('220, 36, 34, 255');
  await expect(example).toContainText('34, 84, 220, 255');
  await expect(example).toContainText('35, 179, 89, 128');
  await expect(example).toContainText('34, 85, 220, 255');
  await expect(example).toContainText('0, 0, 2, 0');
  await expect(example).toContainText('78 B');
  await expect(example).toContainText('Width to 32');
  await expect(example).toContainText('32 × 16');
  await expect(example).toContainText('114 B');
  await expect(example).toContainText('quality 75');
  await expect(example).toContainText('VP8X');
  await expect(example).toContainText('176 B');
  await expect(example).toContainText('quality 100 is still lossy');

  // Blank=lossless / typed=lossy, alpha/text/link truths and SMIL strip.
  const truths = page.locator('section[aria-labelledby="quality-alpha-links"]');
  await expect(truths).toContainText('lossless flag only when the field is blank');
  await expect(truths).toContainText('alpha 128');
  await expect(truths).toContainText('locally available font');
  await expect(truths).toContainText('Some linked images, fonts, or styles were omitted.');
  await expect(truths).toContainText('stripped before rendering');
  await expect(page.locator('section[aria-labelledby="worked-example"] a[href="/image-tools/svg-to-png/"]')).toBeVisible();
  await expect(truths.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.sw-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('method 3');
  await expect(details).toContainText(INVALID);
  await expect(details).toContainText(DIMENSIONS);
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

test('svg-to-webp fixtures run through the real controls: size per sizing case, blank lossless exact, typed quality lossy, text and omission notice', async ({ page }) => {
  test.setTimeout(300_000);

  // viewBox-only, blank size and quality: VP8L lossless; opaque/transparent exact, semi within 2.
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(bandsViewBox);
  const full = await convert(page, 'bands-viewbox.webp');
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(chunkType(full)).toBe('VP8L');
  expect(await pixel(full, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 16)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(full, 40, 16);
  expect(await pixel(full, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 15, 16)).toEqual([220, 36, 34, 255]); // band edge, exact when lossless
  expect(await pixel(full, 16, 16)).toEqual([34, 84, 220, 255]);

  // Typed Width scales the drawn raster to fit and stays lossless while quality is blank:
  // 32x16 VP8L, band centres hold; transparent RGB under alpha 0 is not asserted (Lanczos fringe).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands-viewbox.webp');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 32, height: 16, hasAlpha: true });
  expect(chunkType(fitted)).toBe('VP8L');
  expect(await pixel(fitted, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 12, 8)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(fitted, 20, 8);
  expect((await pixel(fitted, 28, 8))[3]).toBe(0);

  // Typed quality 75 on a fresh page: lossy VP8X, not VP8L. Band centres within the measured
  // tolerance; transparent area asserted by alpha only (lossy RGB under alpha 0 is not preserved).
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(bandsViewBox);
  await page.getByLabel(/WebP quality/i).fill('75');
  const lossy = await convert(page, 'bands-viewbox.webp');
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(chunkType(lossy)).not.toBe('VP8L');
  await expectWithin(lossy, 8, 16, [220, 36, 34, 255], 6);
  await expectWithin(lossy, 24, 16, [34, 84, 220, 255], 6);
  await expectWithin(lossy, 40, 16, [36, 180, 90, 128], 4);
  expect((await pixel(lossy, 56, 16))[3]).toBe(0);

  // width/height attributes win over the viewBox: declared 32x16 over a 64x32 viewBox, blank VP8L.
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(bandsAttrs);
  const attrs = await convert(page, 'bands-attrs.webp');
  await expect(sharp(attrs).metadata()).resolves.toMatchObject({ format: 'webp', width: 32, height: 16, hasAlpha: true });
  expect(chunkType(attrs)).toBe('VP8L');
  expect(await pixel(attrs, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(attrs, 12, 8)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(attrs, 20, 8);
  expect(await pixel(attrs, 28, 8)).toEqual([0, 0, 0, 0]);

  // Percentage sizes fall back to the viewBox side: 100% x 100% over 64x32 -> 64x32, blank VP8L.
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(bandsPercent);
  const percent = await convert(page, 'bands-percent.webp');
  await expect(sharp(percent).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(chunkType(percent)).toBe('VP8L');
  expect(await pixel(percent, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(percent, 24, 16)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(percent, 40, 16);
  expect(await pixel(percent, 56, 16)).toEqual([0, 0, 0, 0]);

  // Width-only: height side alone falls back to the viewBox (48x32); artwork fitted and centred,
  // so rows above y=4 are transparent letterbox on every side of the band area. Blank VP8L.
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(widthOnly);
  const mixed = await convert(page, 'width-only.webp');
  await expect(sharp(mixed).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 32, hasAlpha: true });
  expect(chunkType(mixed)).toBe('VP8L');
  expect(await pixel(mixed, 6, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(mixed, 18, 16)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(mixed, 30, 16);
  expect(await pixel(mixed, 42, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(mixed, 24, 2)).toEqual([0, 0, 0, 0]); // letterbox row
  expect(await pixel(mixed, 0, 0)).toEqual([0, 0, 0, 0]);

  // Text renders with a device font: glyphs present as dark opaque pixels, background transparent.
  // (Exact glyph pixels are font-dependent and deliberately not asserted; the probe counted 68.)
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(textFixture);
  const text = await convert(page, 'text.webp');
  await expect(sharp(text).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(chunkType(text)).toBe('VP8L');
  expect(await darkGlyphPixels(text)).toBeGreaterThan(0);
  expect(await pixel(text, 2, 2)).toEqual([0, 0, 0, 0]);

  // Linked artwork is omitted and the result carries the published notice; embedded art converts.
  await page.goto('/image-tools/svg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(externalFixture);
  const external = await convert(page, 'external.webp');
  await expect(sharp(external).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(external, 8, 16)).toEqual([220, 36, 34, 255]);
  // Linked area pixel is browser/network-dependent (Chromium may paint a fetched
  // placeholder where the linked image would go), so only the notice is asserted.
  const notice = page.locator('.result-notice');
  await expect(notice).toBeVisible({ timeout: 60000 });
  await expect(notice).toContainText(
    'Some linked images, fonts, or styles were omitted. Only artwork stored inside this file was converted.',
  );
});

test('svg-to-webp refusals: bad bytes, mm units, DOCTYPE, sizeless and oversize declared size produce no download', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/svg-to-webp/');

  const bandsBody =
    '<rect x="0" y="0" width="16" height="32" fill="rgb(220,36,34)"/>' +
    '<rect x="16" y="0" width="16" height="32" fill="rgb(34,84,220)"/>' +
    '<rect x="32" y="0" width="16" height="32" fill="rgb(36,180,90)" fill-opacity="0.5"/>';

  async function expectRefusal(name: string, content: string, message: string) {
    await page.locator('input[type=file]').setInputFiles({
      name, mimeType: 'image/svg+xml', buffer: Buffer.from(content),
    });
    await page.locator('[data-wb-run], [data-run]').click();
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 60000 });
    await expect(alert).toHaveText(message);
    await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
  }

  // Non-SVG bytes named .svg are refused as unreadable.
  await expectRefusal('notes.svg', 'not an svg', INVALID);

  // Physical units are not read, even with a viewBox: the width/height sides have no usable size.
  await expectRefusal(
    'millimetres.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="25mm" height="10mm" viewBox="0 0 64 32">${bandsBody}</svg>`,
    INVALID,
  );

  // A DOCTYPE declaration is refused before parsing.
  await expectRefusal(
    'doctype.svg',
    `<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" viewBox="0 0 64 32">${bandsBody}</svg>`,
    INVALID,
  );

  // No width/height and no viewBox: neither side has a usable size, so no substitute is offered.
  await expectRefusal(
    'sizeless.svg',
    `<svg xmlns="http://www.w3.org/2000/svg">${bandsBody}</svg>`,
    INVALID,
  );

  // Declared size over the 4,096 px cap is refused before rendering, with the dimension message.
  await expectRefusal(
    'too-wide.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="4097" height="4" viewBox="0 0 4097 4">${bandsBody}</svg>`,
    DIMENSIONS,
  );
});

test('svg-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/svg-to-webp/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for svg-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/svg-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sw-section')).toHaveCount(0);
});
