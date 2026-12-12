import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function threePagePdf() {
  const pdf = await PDFDocument.create();
  for (const number of [1, 2, 3]) {
    const sheet = pdf.addPage([400, 500]);
    sheet.drawText(`Fixture page ${number} of 3`, { x: 45, y: 460, size: 18 });
    if (number < 3) sheet.drawText('SECRET-ALPHA-123', { x: 45, y: 400, size: 18 });
  }
  return pdf.save();
}

async function pick(page: Page, bytes: Uint8Array) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'contract.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    return await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.flatMap((item) => 'str' in item ? [item.str] : []).join(' ');
    }));
  } finally {
    await task.destroy();
  }
}

test('redact-pdf landing has distinct SEO metadata, a covered-vs-removed comparison, a verified example, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/redact-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/Redact PDF — Permanently Remove Text, Not Just Cover It/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Black out names, account numbers, and signatures so the text is gone from the file — not hidden under a box\. Every page is rebuilt as an image on your device\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/redact-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Redact PDF', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Black box drawn over text');
  await expect(comparison).toContainText('can still be found by search and copied out');
  await expect(comparison).toContainText('Redact PDF here');

  const example = page.locator('.tool-example');
  await expect(example).toContainText('3 pages, 3 areas blacked out');
  await expect(page.locator('.tool-limitations')).toContainText('4,000 pixels on the longest edge');
  await expect(page.locator('.tool-limitations')).toContainText('1,224 × 1,584 px');

  const app = await page.goto('/app/redact-pdf/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('redact-pdf worked example replays: one box on every page leaves empty extracted text', async ({ page }) => {
  await page.goto('/pdf-tools/redact-pdf/');
  await pick(page, await threePagePdf());
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();

  await page.getByText('Enter coordinates instead').click();
  await page.getByLabel('Left (%)', { exact: true }).fill('10');
  await page.getByLabel('Top (%)', { exact: true }).fill('15');
  await page.getByLabel('Width (%)', { exact: true }).fill('50');
  await page.getByLabel('Height (%)', { exact: true }).fill('12');
  await page.getByRole('button', { name: 'Add redaction area' }).click();
  await expect(page.getByText('1 area marked')).toBeVisible();

  await page.getByRole('button', { name: 'Copy area 1 to every page' }).click();
  await expect(page.getByText('3 areas marked')).toBeVisible();

  await page.getByRole('button', { name: 'Apply redactions' }).click();
  await expect(page.locator('[data-status]')).toContainText('3 pages, 3 areas blacked out');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('contract-redacted.pdf');
  const bytes = await readFile((await download.path())!);
  expect(await readText(bytes)).toEqual(['', '', '']);
});
