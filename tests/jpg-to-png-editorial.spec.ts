import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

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

test('jpg-to-png landing has distinct SEO metadata, a changes/what-not comparison, a measured example, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/jpg-to-png/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/JPG to PNG — Keep Every Pixel, Expect a Bigger File/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Convert JPG photos to lossless PNG in your browser at the same display dimensions\. PNG stops further quality loss on re-saving — and usually makes photo files larger, not smaller\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/jpg-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert JPG to PNG', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Conversion does not cut out a background.');
  await expect(comparison).toContainText('Exactly those decoded pixels, stored losslessly.');

  const example = page.locator('.tool-example');
  await expect(example).toContainText('1,425,625');
  await expect(example).toContainText('398,234');

  const app = await page.goto('/app/jpg-to-png/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('jpg-to-png worked example replays through the real controls', async ({ page }) => {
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
});
