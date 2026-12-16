import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

// Published example: a probe-generated 1-page AcroForm PDF (blank input) and the
// filled copy produced by applying the workspace's setText/check/select calls and
// a plain pdf.save() to <stem>-filled.pdf. Byte counts and read-back values below
// are the probe's measured results (.scratch/fill-pdf-form-probe/probe.mjs).
const exampleInput = fileURLToPath(new URL('./fixtures/examples/fill-pdf-form/minimal-form.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('./fixtures/examples/fill-pdf-form/minimal-form-filled.pdf', import.meta.url));
const TYPED = 'Maya Patel';
const INPUT_BYTES = 5769;
const OUTPUT_BYTES = 6556;

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadFilled(page: Page) {
  const link = page.getByRole('link', { name: /Download PDF/ });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { filename: download.suggestedFilename(), bytes: await readFile((await download.path())!) };
}

test('fill-pdf-form landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/fill-pdf-form/');
});

test('fill-pdf-form test fixture runs through the real controls and reads back in pdf-lib', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/pdf-tools/fill-pdf-form/');
  await pickPdf(page, await readFile(exampleInput), 'minimal-form.pdf');
  await expect(page.getByLabel('Fullname', { exact: true })).toBeVisible({ timeout: 60000 });
  await page.getByLabel('Fullname', { exact: true }).fill(TYPED);
  await page.getByLabel('Subscribe', { exact: true }).check();
  await page.getByLabel('Office', { exact: true }).selectOption('South');
  await page.getByLabel('Plan', { exact: true }).selectOption('Pro');
  await page.getByRole('button', { name: 'Save filled PDF', exact: true }).click();

  const { filename, bytes } = await downloadFilled(page);
  expect(filename).toBe('minimal-form-filled.pdf');
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  expect(form.getTextField('fullname').getText()).toBe(TYPED);
  expect(form.getCheckBox('subscribe').isChecked()).toBe(true);
  expect(form.getDropdown('office').getSelected()).toEqual(['South']);
  expect(form.getRadioGroup('plan').getSelected()).toBe('Pro');
  // Kept editable, not flattened: every field is still in the download.
  expect(form.getFields()).toHaveLength(4);
  expect(uploads).toEqual([]);
});

test('fill-pdf-form refuses PDFs without supported fields with the published messages', async ({ page }) => {
  test.setTimeout(90_000);

  // No AcroForm at all: plain single-page PDF.
  const plain = await PDFDocument.create();
  plain.addPage([300, 200]);
  await page.goto('/pdf-tools/fill-pdf-form/');
  await pickPdf(page, await plain.save(), 'plain.pdf');
  await expect(page.getByRole('alert')).toHaveText('Choose a PDF with standard interactive form fields.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // AcroForm present but its only field is read-only, so no control can be built.
  const lockedDoc = await PDFDocument.create();
  const font = await lockedDoc.embedFont(StandardFonts.Helvetica);
  const lockedPage = lockedDoc.addPage([400, 300]);
  lockedPage.drawText('Locked form', { x: 40, y: 250, size: 14, font });
  const locked = lockedDoc.getForm().createTextField('internal_code');
  locked.addToPage(lockedPage, { x: 40, y: 200, width: 160, height: 24 });
  locked.enableReadOnly();
  await page.goto('/pdf-tools/fill-pdf-form/');
  await pickPdf(page, await lockedDoc.save(), 'locked.pdf');
  await expect(page.getByRole('alert')).toHaveText('This PDF has no supported editable fields.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('fill-pdf-form landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/fill-pdf-form/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for fill-pdf-form stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/fill-pdf-form/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fp-table')).toHaveCount(0);
});
