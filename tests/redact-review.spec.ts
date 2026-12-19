import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function threePagePdf() {
  const pdf = await PDFDocument.create();
  for (const number of [1, 2, 3]) {
    const sheet = pdf.addPage([400, 500]);
    sheet.drawText(`Fixture page ${number} of 3`, { x: 45, y: 460, size: 18 });
    if (number < 3) sheet.drawText('SECRET-ALPHA-123', { x: 45, y: 400, size: 18 });
  }
  return pdf.save();
}

async function addMarkByCoordinates(page: Page) {
  await page.locator('summary').filter({ hasText: 'Enter coordinates instead' }).click();
  await page.getByLabel('Left (%)', { exact: true }).fill('10');
  await page.getByLabel('Top (%)', { exact: true }).fill('15');
  await page.getByLabel('Width (%)', { exact: true }).fill('50');
  await page.getByLabel('Height (%)', { exact: true }).fill('12');
  await page.getByRole('button', { name: 'Add redaction area' }).click();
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

test('a guest copies one redaction box to every page', async ({ page }) => {
  await page.goto('/pdf-tools/redact-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await addMarkByCoordinates(page);
  await expect(page.getByText('1 area marked')).toBeVisible();

  await page.getByRole('button', { name: 'Copy area 1 to every page' }).click();
  await expect(page.getByText('3 areas marked')).toBeVisible();
  await page.locator('[data-stage] [data-page-index="1"]').scrollIntoViewIfNeeded();
  await expect(page.getByRole('img', { name: 'Preview of page 2' })).toBeVisible();
  await expect(page.locator('[data-stage] [data-page-index="1"] .redact-mark')).toHaveCount(1);
});

test('a guest sees a verification readout and downloads text-free pages', async ({ page }) => {
  await page.goto('/pdf-tools/redact-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await addMarkByCoordinates(page);
  await page.getByRole('button', { name: 'Copy area 1 to every page' }).click();
  await expect(page.getByText('3 areas marked')).toBeVisible();

  await page.getByRole('button', { name: 'Apply redactions' }).click();
  await expect(page.locator('[data-summary]')).toContainText('3 pages, 3 areas blacked out');
  await expect(page.locator('[data-status]')).toContainText(/no longer be selected/i);

  const bytes = await downloadPdf(page);
  expect(await readText(bytes)).toEqual(['', '', '']);
});

test('a guest reviews every mark from one list and jumps to each page', async ({ page }) => {
  await page.goto('/app/redact-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await addMarkByCoordinates(page);
  await page.getByRole('button', { name: 'Copy area 1 to every page' }).click();
  await expect(page.getByText('3 areas marked')).toBeVisible();

  await page.getByText('Review all marks').click();
  await expect(page.getByText('Page 1 — left 10%, top 15%, 50% wide, 12% tall')).toBeVisible();
  await expect(page.getByText('Page 2 — left 10%, top 15%, 50% wide, 12% tall')).toBeVisible();
  await expect(page.getByText('Page 3 — left 10%, top 15%, 50% wide, 12% tall')).toBeVisible();

  await page.getByRole('button', { name: 'Go to area 3 on page 3' }).click();
  await expect(page.getByRole('img', { name: 'Preview of page 3' })).toBeVisible();
  await expect(page.locator('[data-overlay] .redact-mark')).toHaveCount(1);
});

test('draw boxes mode is enabled automatically on load so dragging marks immediately', async ({ page }) => {
  await page.goto('/app/redact-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Draw boxes' })).toHaveAttribute('aria-pressed', 'true');

  // Drag immediately without clicking Draw boxes first.
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.27);
  await page.mouse.up();
  await expect(page.getByText('1 area marked')).toBeVisible();
  await expect(page.locator('[data-overlay] .redact-mark')).toHaveCount(1);

  // Switching to Scroll page pauses drawing; clicking Draw boxes re-enables it.
  await page.getByRole('button', { name: 'Scroll page' }).click();
  await expect(page.getByRole('button', { name: 'Draw boxes' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Draw boxes' }).click();
  await expect(page.getByRole('button', { name: 'Draw boxes' })).toHaveAttribute('aria-pressed', 'true');
});
