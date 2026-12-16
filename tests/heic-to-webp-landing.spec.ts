import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: still.heic is 48 × 24 px, 514 bytes (no alpha, no ICC); phone-size.heic is
// 4032 × 3024 px, 1,033,000 bytes (EXIF+ICC present). The published still.webp beside the
// landing pair is the download this tool produces from still.heic with the quality field
// blank (lossless): 48 × 24 px, 84 bytes, hasAlpha false, pixel (8,12) = 219,35,35 and
// (40,12) = white. Node probes with the repo's magick-wasm x86 (browser variant) and x64
// builds gave byte-identical default output; explicit quality 92 gave 108 bytes with pixel
// (8,12) = 219,34,35 and explicit 100 gave 106 bytes with the same shifted pixel (any typed
// quality is lossy per image-codecs.ts). Phone-size figures are from the repo-exact x86
// Node probe including the ICC-to-sRGB transform: lossless (blank) 4,173,880 bytes,
// quality 92 734,708 bytes; the browser replays below assert both exactly.
const stillHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));
const phoneSize = fileURLToPath(new URL('./fixtures/image-tools/phone-size.heic', import.meta.url)); // 4032 × 3024, 1,033,000 bytes
const publishedHeic = fileURLToPath(new URL('./fixtures/examples/heic-to-webp/still.heic', import.meta.url));
const publishedWebp = fileURLToPath(new URL('./fixtures/examples/heic-to-webp/still.webp', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert HEIC to WebP', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('heic-to-webp landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/heic-to-webp/');
});

test('heic-to-webp test fixture runs through the real controls: lossless still.webp byte-for-byte, typed quality is lossy, full-size defaults', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/heic-to-webp/');
  await page.locator('input[type=file]').setInputFiles(stillHeic);

  // Quality blank: byte-for-byte the lossless WebP published beside the example pair.
  const full = await convert(page, 'still.webp');
  expect(full.equals(await readFile(publishedWebp))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Typed quality is lossy even at 100: different bytes, shifted pixel (Node-probed values).
  await page.getByLabel(/WebP quality/i).fill('92');
  const lossy92 = await convert(page, 'still.webp');
  expect(lossy92.equals(full)).toBe(false);
  expect(lossy92.length).toBe(108);
  await expect(sharp(lossy92).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24 });
  expect(await pixel(lossy92, 8, 12)).toEqual([219, 34, 35, 255]);

  await page.getByLabel(/WebP quality/i).fill('100');
  const lossy100 = await convert(page, 'still.webp');
  expect(lossy100.equals(full)).toBe(false);
  expect(lossy100.length).toBe(106);
  expect(await pixel(lossy100, 8, 12)).toEqual([219, 34, 35, 255]);

  // Width only (quality cleared back to the lossless default): fits proportionally to 24 × 12 px.
  await page.getByLabel(/WebP quality/i).fill('');
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'still.webp');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 24, height: 12 });

  // Full-size photo: blank quality is the published lossless byte count; quality 92 the published lossy count.
  await page.goto('/image-tools/heic-to-webp/');
  await page.locator('input[type=file]').setInputFiles(phoneSize);
  const phone = await convert(page, 'phone-size.webp');
  expect(phone.length).toBe(4_173_880);
  const phoneMeta = await sharp(phone).metadata();
  expect(phoneMeta).toMatchObject({ format: 'webp', width: 4032, height: 3024, hasAlpha: false });
  expect(phoneMeta.exif).toBeFalsy();
  expect(phoneMeta.icc).toBeFalsy();

  await page.getByLabel(/WebP quality/i).fill('92');
  const phone92 = await convert(page, 'phone-size.webp');
  expect(phone92.length).toBe(734_708);
  await expect(sharp(phone92).metadata()).resolves.toMatchObject({ format: 'webp', width: 4032, height: 3024, hasAlpha: false });
});

test('a HEVC sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(stillHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-webp/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert HEIC to WebP', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('heic-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-webp/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hw-pair')).toBeHidden();
});
