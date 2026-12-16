import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: still.heic is 48 × 24 px, 514 bytes (no alpha, no ICC); phone-size.heic is
// 4032 × 3024 px, 1,033,000 bytes (EXIF+ICC present). The published still.png beside the
// landing pair is the download this tool produces from still.heic: 48 × 24 px, 126 bytes,
// hasAlpha false, pixel (8,12) = 219,35,35 and (40,12) = white (Node probe with the repo's
// magick-wasm x86 and x64 builds gave byte-identical output; see probe log in .scratch).
// The phone-size PNG byte count (6,905,398) is from the same repo-exact Node probe
// including the ICC-to-sRGB transform; the browser replay below asserts it exactly.
const stillHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));
const phoneSize = fileURLToPath(new URL('./fixtures/image-tools/phone-size.heic', import.meta.url)); // 4032 × 3024, 1,033,000 bytes
const publishedHeic = fileURLToPath(new URL('./fixtures/examples/heic-to-png/still.heic', import.meta.url));
const publishedPng = fileURLToPath(new URL('./fixtures/examples/heic-to-png/still.png', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert HEIC to PNG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('heic-to-png landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/heic-to-png/');
});

test('heic-to-png test fixture runs through the real controls: still.png byte-for-byte, proportional width fit, full-size PNG', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/image-tools/heic-to-png/');
  await page.locator('input[type=file]').setInputFiles(stillHeic);

  // Full size: byte-for-byte the PNG published beside the example pair.
  const full = await convert(page, 'still.png');
  expect(full.equals(await readFile(publishedPng))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 24 × 12 px (dimensions asserted, bytes not published).
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'still.png');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 24, height: 12 });

  // Full-size photo: dimensions kept, PNG larger than the HEIC at the published byte count.
  await page.goto('/image-tools/heic-to-png/');
  await page.locator('input[type=file]').setInputFiles(phoneSize);
  const phone = await convert(page, 'phone-size.png');
  expect(phone.length).toBe(6_905_398);
  const phoneMeta = await sharp(phone).metadata();
  expect(phoneMeta).toMatchObject({ format: 'png', width: 4032, height: 3024, hasAlpha: false });
  expect(phoneMeta.exif).toBeFalsy();
  expect(phoneMeta.icc).toBeFalsy();
});

test('a HEVC sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(stillHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert HEIC to PNG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('heic-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hp-pair')).toBeHidden();
});
