import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';

const scene = fileURLToPath(new URL('./fixtures/image-tools/scene.png', import.meta.url)); // 120 × 80
const redTransparent = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)); // 48 × 24 RGBA

async function buildPdf(page: Page) {
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.getByRole('link', { name: /Download PDF/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('images.pdf');
  const bytes = await readFile((await download.path())!);
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
}

test('images-to-pdf landing has distinct SEO metadata, a paper-size comparison, a measured example, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/images-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/Images to PDF — Combine Photos One per Page, in Your Order/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Combine up to 30 JPG, PNG, WebP, HEIC, BMP, GIF, or TIFF photos into one PDF in your browser — one image per page, your order, Fit, A4, or US Letter paper\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/images-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Images to PDF', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Every page is the exact sheet');
  await expect(comparison).toContainText('Small (18 pt)');

  const example = page.locator('.tool-example');
  await expect(example).toContainText('612 × 408 pt');
  await expect(example).toContainText('612 × 306 pt');

  const app = await page.goto('/app/images-to-pdf/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('images-to-pdf worked example replays: Fit sizes pages to images, A4 landscape fixes the sheet', async ({ page }) => {
  await page.goto('/pdf-tools/images-to-pdf/');
  await page.locator('input[type=file]').setInputFiles([scene, redTransparent]);
  await expect(page.locator('[data-status]')).toContainText('2 images selected');

  // Default: Fit each image, no margins, portrait.
  expect(await buildPdf(page)).toEqual([[612, 408], [612, 306]]);

  await page.goto('/pdf-tools/images-to-pdf/');
  await page.locator('input[type=file]').setInputFiles([scene, redTransparent]);
  await page.getByLabel('Paper size').selectOption('a4');
  await page.getByLabel('Orientation').selectOption('landscape');
  expect(await buildPdf(page)).toEqual([[842, 595], [842, 595]]);
});
