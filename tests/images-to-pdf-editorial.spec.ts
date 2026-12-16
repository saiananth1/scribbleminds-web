import { expectCompactLanding } from './public-guide';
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

test('images-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/images-to-pdf/');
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
  await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
  expect(await buildPdf(page)).toEqual([[842, 595], [842, 595]]);
});
