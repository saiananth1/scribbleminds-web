import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

async function samplePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([595, 842]).drawText('Quarterly Agreement — Confidential 123-45', { x: 60, y: 740, size: 18, font });
  return Buffer.from(await doc.save());
}

async function sampleFormPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const field = doc.getForm().createTextField('Applicant Name');
  field.addToPage(page, { x: 60, y: 700, width: 240, height: 28 });
  return Buffer.from(await doc.save());
}

async function expectInlineExportRow(page: Page) {
  const exportBtn = page.locator('.pdf-export').getByRole('button', { name: 'Export As', exact: true });
  const printBtn = page.locator('.pdf-export [data-compress-icons]').getByRole('button', { name: /Print result/ });
  const deleteBtn = page.locator('.pdf-export [data-compress-icons]').getByRole('button', { name: 'Delete result', exact: true });
  await expect(exportBtn).toBeVisible();
  await expect(printBtn).toBeVisible();
  await expect(deleteBtn).toBeVisible();
  await expect(printBtn.locator('svg')).toHaveCount(1);
  await expect(deleteBtn.locator('svg')).toHaveCount(1);
  expect((await printBtn.textContent())?.trim()).toBe('');
  expect((await deleteBtn.textContent())?.trim()).toBe('');
  const [exportBox, printBox, deleteBox] = await Promise.all([
    exportBtn.boundingBox(),
    printBtn.boundingBox(),
    deleteBtn.boundingBox(),
  ]);
  expect(Math.abs(exportBox!.y - printBox!.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(exportBox!.y - deleteBox!.y)).toBeLessThanOrEqual(2);
  expect(printBox!.x).toBeGreaterThanOrEqual(exportBox!.x + exportBox!.width - 1);
  expect(deleteBox!.x).toBeGreaterThanOrEqual(printBox!.x + printBox!.width - 1);
}

test('edit-pdf toggles contextual options, supports inline text editing, and renders inline export icons', async ({ page }) => {
  await page.goto('/app/edit-pdf/');
  await page.locator('[data-picker]').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: await samplePdf() });
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();

  // Only text options are visible by default; image/shape options stay hidden.
  await expect(page.locator('[data-text-block]')).toBeVisible();
  await expect(page.locator('[data-image-block]')).toBeHidden();
  await expect(page.locator('[data-shape-block]')).toBeHidden();

  // Switching to Rectangle reveals shape options and hides text options.
  await page.getByLabel('Rectangle', { exact: true }).check();
  await expect(page.locator('[data-text-block]')).toBeHidden();
  await expect(page.locator('[data-shape-block]')).toBeVisible();
  await expect(page.locator('[data-rect-block]')).toBeVisible();

  // Switch back to Text box, place it, and edit it inline via double-click.
  await page.getByLabel('Text box', { exact: true }).check();
  await page.getByLabel('Text to add').fill('Draft note');
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
  const chip = page.locator('[data-edit-object]').first();
  await chip.dblclick();
  const inline = page.locator('.edit-inline-input');
  await expect(inline).toBeVisible();
  await inline.fill('Final note');
  await inline.press('Enter');
  await expect(page.getByLabel('Text to add')).toHaveValue('Final note');

  await page.locator('[data-save]').click();
  await expect(page.locator('[data-download]')).toBeVisible();
  await expectInlineExportRow(page);
});

test('fill-pdf-form updates preview after save and renders inline export icons', async ({ page }) => {
  await page.goto('/app/fill-pdf-form/');
  await page.locator('[data-picker]').setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer: await sampleFormPdf() });
  await expect(page.getByLabel('Applicant Name', { exact: true })).toBeVisible();
  await page.getByLabel('Applicant Name', { exact: true }).fill('Jordan Rivera');
  await page.getByRole('button', { name: 'Save filled PDF', exact: true }).click();
  await expect(page.locator('[data-download]')).toBeVisible();
  await expect(page.locator('[data-preview-meta]')).toContainText('form-filled.pdf');
  await expectInlineExportRow(page);
});

test('redact-pdf and sign-pdf render inline export icons after export', async ({ page }) => {
  const bytes = await samplePdf();

  // Redact PDF
  await page.goto('/app/redact-pdf/');
  await page.locator('[data-picker]').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: bytes });
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await page.locator('summary').filter({ hasText: 'Enter coordinates instead' }).click();
  await page.getByLabel('Left (%)', { exact: true }).fill('10');
  await page.getByLabel('Top (%)', { exact: true }).fill('10');
  await page.getByLabel('Width (%)', { exact: true }).fill('40');
  await page.getByLabel('Height (%)', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Add redaction area' }).click();
  await page.locator('[data-save]').click();
  await expect(page.locator('[data-download]')).toBeVisible({ timeout: 30_000 });
  await expectInlineExportRow(page);

  // Sign PDF
  await page.goto('/app/sign-pdf/');
  await page.locator('[data-picker]').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: bytes });
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await page.getByLabel('Full name', { exact: true }).fill('Jordan Rivera');
  await page.locator('[data-sign]').click();
  await expect(page.locator('[data-download]')).toBeVisible();
  await expectInlineExportRow(page);

  // Delete icon resets back to the file picker cleanly.
  await page.locator('.pdf-export [data-compress-icons]').getByRole('button', { name: 'Delete result', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeVisible();
});
