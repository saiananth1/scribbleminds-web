import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

async function pick(page: Page, bytes: Uint8Array, name = 'quarterly-report.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function letterPdf() {
  const pdf = await PDFDocument.create();
  for (const label of ['Alpha', 'Beta', 'Gamma']) {
    pdf.addPage([612, 792]).drawText(label, { x: 72, y: 700, size: 24 });
  }
  return pdf.save();
}

test('pdf-to-jpg landing has distinct SEO metadata, page-image comparison, verified example, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-to-jpg/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle('PDF to JPG Converter — Save Whole Pages | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Convert selected PDF pages to white-backed JPGs in your browser\. Export up to 30 pages per run and save them individually or as a ZIP\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PDF to JPG', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Extract Images from PDF');
  await expect(comparison).toContainText('at their stored size');
  await expect(comparison).toContainText('PDF to PNG');
  await expect(comparison).toContainText('no JPEG artifacts');
  await expect(page.locator('.howto-steps')).toContainText('Repeated pages are exported once, in the order you enter them.');

  const example = page.locator('.tool-example');
  await expect(example).toContainText('slides-page-5.jpg');
  await expect(example).toContainText('Download all (.zip) bundle appears from two pages upward');

  await expect(page.locator('.features-section')).toContainText('1,224 × 1,584 px');

  const app = await page.goto('/app/pdf-to-jpg/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('pdf-to-jpg single-page export downloads one 1224 × 1584 JPG with no ZIP bundle', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-to-jpg/');
  await pick(page, await letterPdf());
  await page.getByLabel('Pages to export').fill('2');
  await page.getByRole('button', { name: 'Convert to JPG', exact: true }).click();

  const link = page.getByRole('link', { name: /Download JPG/ });
  await expect(link).toHaveCount(1);
  await expect(page.locator('.pdf-result-zip')).toBeHidden();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    link.click(),
  ]);
  expect(download.suggestedFilename()).toBe('quarterly-report-page-2.jpg');
  const bytes = await readFile((await download.path())!);
  await expect(sharp(bytes).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 1224, height: 1584 });
});
