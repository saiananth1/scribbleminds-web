import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-written, test assets only, never served from the landing page):
// bands.svg (280 bytes) — viewBox only, no width/height: <svg ... viewBox="0 0 64 32"> with
// four 16 px bands: opaque red rgb(220,36,34), opaque blue rgb(34,84,220), green
// rgb(36,180,90) at fill-opacity 0.5, and a fourth quarter with no rect (transparent).
// sized.svg (216 bytes) — width="48" height="24" viewBox="0 0 24 12", red and blue
// thirds plus an empty right third.
// text.svg (219 bytes) — viewBox="0 0 64 32", white rect and black <text>Ag</text> at 16 px.
//
// The probe (.scratch/svg-to-jpg-probe/probe.mjs) mirrors src/tools/image/process-image.ts
// rasterizeSvg size arithmetic (declared plain/px numbers rounded, missing or percentage
// sides fall back to the matching viewBox dimension, other units contribute no size,
// 4,096 px / 12.5 MP caps checked before drawing) and the JPG branch of
// src/tools/image/image-codecs.ts (PNG intermediate read by Magick, backgroundColor white,
// alpha removed, quality 92 when blank) with the repo Magick WASM x86 build. The drawing
// step differs by necessity: the tool draws with the page canvas, the Node probe drew with
// sharp/librsvg at the mirrored size. Flat interiors and the empty region therefore
// transfer, but anti-aliased edges, semi-transparent alpha rounding (probe raster semi
// green 35, 179, 89, 128) and text glyph shapes can differ — so, unlike the BMP spec,
// this spec does NOT assert live JPG byte lengths against the probe (372 B full size,
// 389 B at Width 32, 321 B at quality 75, 334 B for sized.svg); it asserts format,
// dimensions and pixels. Probe results: bands blank -> 64x32 JPG, centres within 1 per
// channel of the flattened colour, empty centre (56,16) exactly 255,255,255; markers SOF0
// with 0x11 sampling on all components at quality 92 (the code sets no subsampling or
// progressive option). Width 32 -> 32x16, centres within 4 (red 216, 39, 33); quality 75
// -> centres within 2; Width 128 -> 128x64 (raster resized after drawing, not re-rendered).
// Sized declared 48x24 (viewBox 24x12) -> 48x24 JPG, empty centre (40,12) exactly white.
// Text probe: 61 dark (<80) pixels in the raster, 62 in its JPG, bbox x9-25 y11-24.
// Live tolerances below allow the probe deviations plus canvas-vs-librsvg rounding:
// 3 for opaque centres and 4 for the semi-transparent / quality-75 centres at full size,
// 6 for the fitted-width centres, and the empty centre is asserted exactly white.

const bandsFixture = fileURLToPath(new URL('./fixtures/examples/svg-to-jpg/bands.svg', import.meta.url));
const sizedFixture = fileURLToPath(new URL('./fixtures/examples/svg-to-jpg/sized.svg', import.meta.url));
const textFixture = fileURLToPath(new URL('./fixtures/examples/svg-to-jpg/text.svg', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function expectNear(buffer: Buffer, x: number, y: number, expected: readonly number[], tol: number) {
  const actual = await pixel(buffer, x, y);
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - expected[channel]), `pixel (${x}, ${y}) channel ${channel}`).toBeLessThanOrEqual(tol);
  }
}

async function darkPixelCount(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let index = 0; index < data.length; index += info.channels) {
    if (data[index] < 80 && data[index + 1] < 80 && data[index + 2] < 80) count += 1;
  }
  return count;
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see bmp-to-jpg spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('svg-to-jpg landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/svg-to-jpg/');
});

test('svg-to-jpg test fixtures run through the real controls: viewBox size, declared size, white flattening, fitted width, typed quality, text glyphs, published refusals', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/svg-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(bandsFixture);

  // Blank size and quality (92): JPEG SOI, viewBox size 64x32, centres near the flattened
  // colours, empty centre exactly white.
  const full = await convert(page, 'bands.jpg');
  expect(full[0]).toBe(0xff);
  expect(full[1]).toBe(0xd8);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(full, 8, 16, [220, 36, 34], 3);
  await expectNear(full, 24, 16, [34, 84, 220], 3);
  await expectNear(full, 40, 16, [145, 217, 172], 4); // half-opacity green flattened over white
  expect(await pixel(full, 56, 16)).toEqual([255, 255, 255, 255]);

  // Width only: the drawn raster is fitted to 32x16 px; centres within 6 (probe max deviation 4).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.jpg');
  expect(fitted[0]).toBe(0xff);
  expect(fitted[1]).toBe(0xd8);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 16, hasAlpha: false });
  await expectNear(fitted, 4, 8, [220, 36, 34], 6);
  await expectNear(fitted, 12, 8, [34, 84, 220], 6);
  await expectNear(fitted, 20, 8, [145, 217, 172], 6);
  expect(await pixel(fitted, 28, 8)).toEqual([255, 255, 255, 255]);

  // Typed quality 75 at full size: still lossy JPEG at the viewBox size, centres within 4.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'bands.jpg');
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(q75, 8, 16, [220, 36, 34], 4);
  await expectNear(q75, 24, 16, [34, 84, 220], 4);
  await expectNear(q75, 40, 16, [145, 217, 172], 4);
  expect(await pixel(q75, 56, 16)).toEqual([255, 255, 255, 255]);

  // Declared size wins over the smaller viewBox: 48x24, empty centre exactly white.
  await page.goto('/image-tools/svg-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(sizedFixture);
  const declared = await convert(page, 'sized.jpg');
  await expect(sharp(declared).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  await expectNear(declared, 8, 12, [220, 36, 34], 3);
  await expectNear(declared, 24, 12, [34, 84, 220], 3);
  expect(await pixel(declared, 40, 12)).toEqual([255, 255, 255, 255]);

  // Text is drawn as picture: dark glyph pixels exist where "Ag" was drawn, and the
  // white field away from the glyphs stays near white. No exact glyph pixel is asserted.
  await page.goto('/image-tools/svg-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(textFixture);
  const textJpg = await convert(page, 'text.jpg');
  await expect(sharp(textJpg).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  expect(await darkPixelCount(textJpg)).toBeGreaterThanOrEqual(10);
  const corner = await pixel(textJpg, 2, 2);
  expect(corner[0]).toBeGreaterThanOrEqual(250);
  expect(corner[1]).toBeGreaterThanOrEqual(250);
  expect(corner[2]).toBeGreaterThanOrEqual(250);

  // A declared size over the 4,096 px side cap is refused with the published message before
  // drawing, no download — a typed smaller Width cannot rescue it.
  await page.goto('/image-tools/svg-to-jpg/');
  const tooWide =
    '<svg xmlns="http://www.w3.org/2000/svg" width="4097" height="4" viewBox="0 0 8 8">' +
    '<rect x="0" y="0" width="8" height="8" fill="rgb(220,36,34)"/></svg>';
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(tooWide) });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Non-SVG bytes named .svg are refused as unreadable, not converted.
  await page.goto('/image-tools/svg-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('not an svg') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // A DOCTYPE declaration is refused before parsing, with the same unreadable message.
  await page.goto('/image-tools/svg-to-jpg/');
  const withDoctype =
    '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32">' +
    '<rect x="0" y="0" width="16" height="32" fill="rgb(220,36,34)"/></svg>';
  await page.locator('input[type=file]').setInputFiles({ name: 'doctype.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(withDoctype) });
  await page.locator('[data-wb-run], [data-run]').click();
  const doctypeError = page.getByRole('alert');
  await expect(doctypeError).toBeVisible({ timeout: 60000 });
  await expect(doctypeError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('svg-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/svg-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for svg-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/svg-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sj-section')).toHaveCount(0);
});
