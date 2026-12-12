import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const phoneSize = fileURLToPath(new URL('./fixtures/image-tools/phone-size.heic', import.meta.url)); // 4032 × 3024, 1,033,000 bytes

async function convertHeic(page: Page) {
  await page.getByRole('button', { name: 'Convert HEIC to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download image phone-size.jpg', exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('phone-size.jpg');
  return readFile((await download.path())!);
}

test('heic-to-jpg landing has distinct SEO metadata, a measured worked example, aligned FAQs, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/heic-to-jpg/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/Convert HEIC to JPG for Upload Forms — iPhone Photos/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Convert a still iPhone HEIC photo to JPG in your browser for forms and Windows\. Keeps full dimensions, removes GPS metadata, no upload or sign-up\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/heic-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HEIC to JPG', level: 1 })).toBeVisible();

  const example = page.locator('.tool-example');
  await expect(example).toContainText('1,548,491');
  await expect(example).toContainText('551,943');
  await expect(example).toContainText('413,959');

  const app = await page.goto('/app/heic-to-jpg/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('heic-to-jpg worked example replays through the real controls', async ({ page }) => {
  await page.goto('/image-tools/heic-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(phoneSize);

  // Default quality 92 at full size: larger than the HEIC, metadata stripped.
  const full = await convertHeic(page);
  expect(full.length).toBe(1_548_491);
  const fullMeta = await sharp(full).metadata();
  expect(fullMeta).toMatchObject({ format: 'jpeg', width: 4032, height: 3024 });
  expect(fullMeta.exif).toBeFalsy();
  expect(fullMeta.icc).toBeFalsy();

  // Quality 75 keeps the dimensions and lands at the published byte count.
  await page.getByLabel(/JPG quality/).fill('75');
  const quality75 = await convertHeic(page);
  expect(quality75.length).toBe(551_943);
  await expect(sharp(quality75).metadata()).resolves.toMatchObject({ width: 4032, height: 3024 });

  // Width 2016 fits proportionally inside the box at 2016 × 1512.
  await page.getByLabel(/JPG quality/).fill('');
  await page.getByLabel(/Width/).fill('2016');
  const fitted = await convertHeic(page);
  expect(fitted.length).toBe(413_959);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ width: 2016, height: 1512 });
});
