import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published measured pair: the seeded JPG from photoJpg() below and the PNG this
// tool downloads from it. Both are linked from the landing and asserted here.
const publishedJpg = fileURLToPath(new URL('./fixtures/examples/jpg-to-png/photo-noise.jpg', import.meta.url));
const publishedPng = fileURLToPath(new URL('./fixtures/examples/jpg-to-png/photo-noise.png', import.meta.url));
const flatJpg = fileURLToPath(new URL('./fixtures/image-tools/rgb.jpg', import.meta.url)); // 48 × 24 px, 721 bytes

// Deterministic photo-like JPG: seeded pixels, stored 800x600, EXIF orientation 6.
async function photoJpg() {
  const raw = Buffer.alloc(800 * 600 * 3);
  let seed = 42;
  for (let i = 0; i < raw.length; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    raw[i] = (seed >>> 8) & 0xff;
  }
  return sharp(raw, { raw: { width: 800, height: 600, channels: 3 } })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

async function convert(page: Page) {
  await page.getByRole('button', { name: 'Convert JPG to PNG', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download image photo-noise.png', exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('photo-noise.png');
  return readFile((await download.path())!);
}

test('jpg-to-png landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/jpg-to-png/');
  const app = await page.goto('/app/jpg-to-png/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('jpg-to-png test fixture runs through the real controls', async ({ page }) => {
  const jpg = await photoJpg();
  expect(jpg.length).toBe(398_234);
  await page.goto('/image-tools/jpg-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo-noise.jpg', mimeType: 'image/jpeg', buffer: jpg });

  const full = await convert(page);
  expect(full.length).toBe(1_425_625);
  const fullMeta = await sharp(full).metadata();
  expect(fullMeta).toMatchObject({ format: 'png', width: 600, height: 800 });
  expect(fullMeta.hasAlpha).toBe(false);
  expect(fullMeta.exif).toBeFalsy();

  await page.getByLabel(/Width/).fill('400');
  const fitted = await convert(page);
  expect(fitted.length).toBe(582_280);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ width: 400, height: 533 });

  // The default-size download is byte-for-byte the PNG published beside the pair,
  // and its pixels are exactly the decoded (orientation-applied) JPG pixels.
  expect(full.equals(await readFile(publishedPng))).toBe(true);
  const decoded = await sharp(jpg).rotate().raw().toBuffer();
  expect((await sharp(full).raw().toBuffer()).equals(decoded)).toBe(true);

  // Counter-example: a flat 48 × 24 JPG (721 bytes) converts to a smaller 142-byte PNG.
  await page.goto('/image-tools/jpg-to-png/');
  await page.locator('input[type=file]').setInputFiles(flatJpg);
  await page.getByRole('button', { name: 'Convert JPG to PNG', exact: true }).click();
  const flatLink = page.getByRole('link', { name: 'Download image rgb.png', exact: true });
  await expect(flatLink).toBeVisible({ timeout: 60000 });
  const [flatDownload] = await Promise.all([page.waitForEvent('download'), flatLink.click()]);
  const flatPng = await readFile((await flatDownload.path())!);
  expect(flatPng.length).toBe(142);
  await expect(sharp(flatPng).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24, hasAlpha: false });
});

test('jpg-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/jpg-to-png/');
    await expectPublicGuide(page);
    await expect(page.getByRole('heading', { name: 'Convert JPG to PNG', level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
