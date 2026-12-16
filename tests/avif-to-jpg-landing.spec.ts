import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: rgba.avif is 48 × 24 px, 491 bytes, ftyp major brand "avif", sRGB 8-bit
// with alpha and no ICC profile. Decoded pixels: the left half is opaque
// 220, 36, 34 and the right half is fully transparent (0, 0, 0, 0).
// The published rgba.jpg is the code-equivalent Node probe output (repo
// @imagemagick/magick-wasm x86 build, following image-codecs.ts: auto-orient,
// sRGB handling, strip, depth 8, white background with alpha removed, JPG
// quality blank = 92): 48 × 24 px, 320 bytes, no alpha, no profile, left pixel
// (8, 12) = 220, 36, 34 and right pixel (40, 12) = 255, 255, 255.
// Typed quality 75 / 80 / 100 gave 331 / 333 / 327 bytes in the same probe, and
// Width 24 (default quality) gave 24 × 12 px, 344 bytes. Browser byte-equality
// was not proven in the Node probe task, so the live replay below asserts
// format, dimensions, byte length and pixels rather than identical bytes.
const fixtureAvif = fileURLToPath(new URL('./fixtures/image-tools/rgba.avif', import.meta.url));
const publishedAvif = fileURLToPath(new URL('./fixtures/examples/avif-to-jpg/rgba.avif', import.meta.url));
const publishedJpg = fileURLToPath(new URL('./fixtures/examples/avif-to-jpg/rgba.jpg', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert AVIF to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('avif-to-jpg landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/avif-to-jpg/');
});

test('avif-to-jpg test fixture runs through the real controls: transparent half flattened on white, width fit, typed quality, published limits', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/avif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixtureAvif);

  // Defaults (quality blank = 92): JPG format and dimensions, white-flattened
  // transparent half, Node-probed byte length. Byte identity is not asserted.
  const full = await convert(page, 'rgba.jpg');
  expect(full.length).toBe(320);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false, channels: 3 });
  expect(await pixel(full, 8, 12)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 24 × 12 px.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'rgba.jpg');
  expect(fitted.length).toBe(344);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 24, height: 12, hasAlpha: false });

  // Typed quality is still lossy JPEG; on this fixture quality 75 measured larger.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'rgba.jpg');
  expect(q75.length).toBe(331);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(q75, 40, 12)).toEqual([255, 255, 255, 255]);

  // A non-AVIF named .avif is refused as unreadable, not converted.
  await page.goto('/image-tools/avif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.avif', mimeType: 'image/avif', buffer: Buffer.from('not an avif') });
  await page.getByRole('button', { name: 'Convert AVIF to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('an avis sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(fixtureAvif));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/avif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.avif',
    mimeType: 'image/avif',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert AVIF to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('avif-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/avif-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for avif-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/avif-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.aj-pair')).toHaveCount(0);
});
