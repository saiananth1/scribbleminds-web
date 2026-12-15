import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-written, generated/asserted by .scratch/svg-to-png-probe/probe.mjs):
// bands-*.svg and width-only.svg share one artwork — red (220,36,34) x0-16, blue (34,84,220)
// x16-32, green (36,180,90) at fill-opacity 0.5 x32-48, nothing x48-64 — over viewBox 64x32,
// differing only in the declared root size: bands-viewbox.svg (viewBox only -> 64x32),
// bands-attrs.svg (width 32 / height 16 -> 32x16, attrs win), bands-percent.svg (100% -> viewBox
// fallback 64x32), width-only.svg (width 48 only -> 48x32, height side falls back per-side and the
// artwork letterboxes inside 48x32). text.svg is a viewBox-only 64x32 <text>H</text>; external.svg
// is viewBox-only with a red rect over the left half and an https <image> over the right half.
//
// The shipped path is src/tools/image/process-image.ts rasterizeSvg(): it computes the raster size
// per side from the tag (bare/px width-height, else that side's viewBox value; % and missing fall
// back, other units refuse), rewrites the root size to those px, renders via browser Image+canvas,
// then the Magick worker re-encodes the canvas PNG (optional Lanczos resize by the typed fields).
// The probe mirrors that size logic exactly and the Magick stage with the repo WASM x86 build,
// rendering probe rasters with librsvg (sharp). Verified probe results: viewBox-only -> 64x32 PNG
// (133 B), Width 32 -> 32x16 (203 B), attrs -> 32x16, percent -> 64x32, width-only -> 48x32 with
// transparent letterbox rows; opaque/transparent band pixels exact at both stages.
//
// Equivalence limits (why some live asserts are not exact): the browser renders through canvas
// (premultiplied) instead of librsvg, so the half-transparent green sample can land one step off the
// probe's (35,179,89,128) in any channel — asserted with a +/-1 tolerance against its declared
// (36,180,90,128) below, never exact. Text glyphs depend on the device font, so the text fixture
// asserts only that dark opaque glyph pixels exist in its region (probe: 68). Final PNG byte counts
// are encoder- and canvas-dependent, so they are not asserted live; dimensions, format, alpha and
// flat-colour pixels are. Engine expectation: desktop-chromium and mobile-webkit run the same
// strict-ish asserts against the same canvas+WASM path (svg-to-png has no native-decoder split);
// any divergence is a defect to surface, not a reason to loosen the Chromium expectations — the
// only tolerance is the documented +/-1 on the half-transparent sample and the glyph-presence scan.
const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/examples/svg-to-png/${name}`, import.meta.url));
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

// The half-transparent green nominally declares rgb(36,180,90) at alpha 128; premultiplied
// rounding in the canvas (and librsvg probe, which measured 35,179,89,128) can shift any
// channel by one step. Assert within 1 per channel rather than an exact engine-specific value.
async function expectSemiGreen(buffer: Buffer, x: number, y: number) {
  const [r, g, b, a] = await pixel(buffer, x, y);
  expect(Math.abs(r - 36)).toBeLessThanOrEqual(1);
  expect(Math.abs(g - 180)).toBeLessThanOrEqual(1);
  expect(Math.abs(b - 90)).toBeLessThanOrEqual(1);
  expect(Math.abs(a - 128)).toBeLessThanOrEqual(1);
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

test('svg-to-png landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/svg-to-png/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/svg-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert SVG to PNG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'sizing', 'worked-example', 'transparency-text-links', 'if-it-fails']) {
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
  const steps = page.locator('.ap-steps');
  await expect(steps).toContainText('Choose SVG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Convert SVG to PNG');
  await expect(steps).toContainText('photo.png');

  // Sizing honesty: per-side table with the probe-verified cases.
  const sizing = page.locator('section[aria-labelledby="sizing"]');
  await expect(sizing).toContainText('64 × 32 px');
  await expect(sizing).toContainText('32 × 16 px');
  await expect(sizing).toContainText('48 × 32 px');
  await expect(sizing).toContainText('48 × 15 px');
  await expect(sizing).toContainText('3em');
  await expect(sizing).toContainText('Refused');
  await expect(sizing).toContainText('no density or DPI step');

  // Worked example carries the probe-verified pixels and fitted size.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('64 × 32');
  await expect(example).toContainText('220, 36, 34, 255');
  await expect(example).toContainText('34, 84, 220, 255');
  await expect(example).toContainText('35, 179, 89, 128');
  await expect(example).toContainText('0, 0, 0, 0');
  await expect(example).toContainText('133 B');
  await expect(example).toContainText('Width to 32');
  await expect(example).toContainText('32 × 16');
  await expect(example).toContainText('203 B');

  // Alpha/text/link truths: alpha 128 kept, local font for text, omission notice quoted, SMIL stripped.
  const alpha = page.locator('section[aria-labelledby="transparency-text-links"]');
  await expect(alpha).toContainText('alpha 128');
  await expect(alpha).toContainText('locally available font');
  await expect(alpha).toContainText('Some linked images, fonts, or styles were omitted.');
  await expect(alpha).toContainText('stripped before rendering');
  await expect(alpha.locator('a[href="/image-tools/svg-to-jpg/"]')).toBeVisible();
  await expect(alpha.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.ap-technical');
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

test('svg-to-png fixtures run through the real controls: size per sizing case, alpha preserved, text glyphs and omission notice', async ({ page }) => {
  test.setTimeout(300_000);

  // viewBox-only, blank size: raster is the viewBox size; opaque/transparent exact, semi within 1.
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(bandsViewBox);
  const full = await convert(page, 'bands-viewbox.png');
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(full, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 16)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(full, 40, 16);
  expect(await pixel(full, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 15, 16)).toEqual([220, 36, 34, 255]); // band edge
  expect(await pixel(full, 16, 16)).toEqual([34, 84, 220, 255]);

  // Typed Width scales the rendered raster to fit: 32 x 16, band centres (alpha included) hold.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands-viewbox.png');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 16, hasAlpha: true });
  expect(await pixel(fitted, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 12, 8)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(fitted, 20, 8);
  expect(await pixel(fitted, 28, 8)).toEqual([0, 0, 0, 0]);

  // width/height attributes win over the viewBox: declared 32x16 over a 64x32 viewBox.
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(bandsAttrs);
  const attrs = await convert(page, 'bands-attrs.png');
  await expect(sharp(attrs).metadata()).resolves.toMatchObject({ format: 'png', width: 32, height: 16, hasAlpha: true });
  expect(await pixel(attrs, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(attrs, 12, 8)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(attrs, 20, 8);
  expect(await pixel(attrs, 28, 8)).toEqual([0, 0, 0, 0]);

  // Percentage sizes fall back to the viewBox side: 100% x 100% over 64x32 -> 64x32.
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(bandsPercent);
  const percent = await convert(page, 'bands-percent.png');
  await expect(sharp(percent).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(percent, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(percent, 24, 16)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(percent, 40, 16);
  expect(await pixel(percent, 56, 16)).toEqual([0, 0, 0, 0]);

  // Width-only: height side alone falls back to the viewBox (48x32); artwork fitted and centred,
  // so rows above y=4 are transparent letterbox on every side of the band area.
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(widthOnly);
  const mixed = await convert(page, 'width-only.png');
  await expect(sharp(mixed).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 32, hasAlpha: true });
  expect(await pixel(mixed, 6, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(mixed, 18, 16)).toEqual([34, 84, 220, 255]);
  await expectSemiGreen(mixed, 30, 16);
  expect(await pixel(mixed, 42, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(mixed, 24, 2)).toEqual([0, 0, 0, 0]); // letterbox row
  expect(await pixel(mixed, 0, 0)).toEqual([0, 0, 0, 0]);

  // Text renders with a device font: glyphs present as dark opaque pixels, background transparent.
  // (Exact glyph pixels are font-dependent and deliberately not asserted; the probe counted 68.)
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(textFixture);
  const text = await convert(page, 'text.png');
  await expect(sharp(text).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: true });
  expect(await darkGlyphPixels(text)).toBeGreaterThan(0);
  expect(await pixel(text, 2, 2)).toEqual([0, 0, 0, 0]);

  // Linked artwork is omitted and the result carries the published notice; embedded art converts.
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(externalFixture);
  const external = await convert(page, 'external.png');
  await expect(sharp(external).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(external, 8, 16)).toEqual([220, 36, 34, 255]);
  // Linked area pixel is browser/network-dependent (Chromium may paint a fetched
  // placeholder where the linked image would go), so only the notice is asserted.
  const notice = page.locator('.result-notice');
  await expect(notice).toBeVisible({ timeout: 60000 });
  await expect(notice).toContainText(
    'Some linked images, fonts, or styles were omitted. Only artwork stored inside this file was converted.',
  );
});

test('svg-to-png refusals: oversize declared size, malformed XML and non-SVG bytes produce no download', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/image-tools/svg-to-png/');

  // Declared size over the 4,096 px cap is refused before rendering, with the published message.
  const oversize =
    '<svg xmlns="http://www.w3.org/2000/svg" width="4097" height="4" viewBox="0 0 4097 4">' +
    '<rect x="0" y="0" width="4097" height="4" fill="rgb(255,0,0)"/></svg>';
  await page.locator('input[type=file]').setInputFiles({
    name: 'too-wide.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(oversize),
  });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Malformed XML (parser error) is refused as unreadable, not rendered.
  const malformed = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect';
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(malformed),
  });
  await page.locator('[data-wb-run], [data-run]').click();
  const malformedError = page.getByRole('alert');
  await expect(malformedError).toBeVisible({ timeout: 60000 });
  await expect(malformedError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Non-SVG bytes named .svg are refused the same way.
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('not an svg'),
  });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('svg-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/svg-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for svg-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/svg-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ap-section')).toHaveCount(0);
});
