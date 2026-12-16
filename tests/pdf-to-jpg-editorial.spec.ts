import { expectCompactLanding } from './public-guide';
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

test('pdf-to-jpg landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-to-jpg/');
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
