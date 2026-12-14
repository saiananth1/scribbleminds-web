import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

// Published example: a probe-generated 1-page AcroForm PDF (blank input) and the
// filled copy produced by applying the workspace's setText/check/select calls and
// a plain pdf.save() to <stem>-filled.pdf. Byte counts and read-back values below
// are the probe's measured results (.scratch/fill-pdf-form-probe/probe.mjs).
const exampleInput = fileURLToPath(new URL('../public/examples/fill-pdf-form/minimal-form.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('../public/examples/fill-pdf-form/minimal-form-filled.pdf', import.meta.url));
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

test('fill-pdf-form landing shows the worked example, field types, requirements and verbatim failures at 320px, with aligned FAQs', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/fill-pdf-form/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/fill-pdf-form\/$/);
  await expect(page.getByRole('heading', { name: 'Fill PDF Form', level: 1 })).toBeVisible();

  for (const id of ['worked-example', 'field-types', 'fill-steps', 'file-requirements', 'keep-editable', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: same field name, typed value and byte counts as the probe.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('fullname');
  await expect(example).toContainText(TYPED);
  await expect(example).toContainText('minimal-form.pdf');
  await expect(example).toContainText('5,769 bytes');
  await expect(example).toContainText('minimal-form-filled.pdf');
  await expect(example).toContainText('6,556 bytes');
  await expect(page.locator('a[href="/examples/fill-pdf-form/minimal-form.pdf"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/fill-pdf-form/minimal-form-filled.pdf"]')).toBeVisible();

  // Published files really are the probe input/output: blank in, values read back out, fields kept.
  const publishedInput = await readFile(exampleInput);
  expect(publishedInput.length).toBe(INPUT_BYTES);
  const inputDoc = await PDFDocument.load(publishedInput);
  const inputForm = inputDoc.getForm();
  expect(inputForm.getFields()).toHaveLength(4);
  expect(inputForm.getTextField('fullname').getText() ?? '').toBe('');
  expect(inputForm.getDropdown('office').getOptions()).toEqual(['North', 'South']);
  expect(inputForm.getRadioGroup('plan').getOptions()).toEqual(['Basic', 'Pro']);

  const publishedOutput = await readFile(exampleOutput);
  expect(publishedOutput.length).toBe(OUTPUT_BYTES);
  const outputDoc = await PDFDocument.load(publishedOutput);
  const outputForm = outputDoc.getForm();
  expect(outputForm.getTextField('fullname').getText()).toBe(TYPED);
  expect(outputForm.getCheckBox('subscribe').isChecked()).toBe(true);
  expect(outputForm.getDropdown('office').getSelected()).toEqual(['South']);
  expect(outputForm.getRadioGroup('plan').getSelected()).toBe('Pro');
  expect(outputForm.getFields()).toHaveLength(4);

  // Supported types, skipped fields, caps and the editable (not flattened) result.
  const types = page.locator('section[aria-labelledby="field-types"]');
  await expect(types).toContainText('Text fields');
  await expect(types).toContainText('Checkboxes');
  await expect(types).toContainText('Single-choice dropdowns');
  await expect(types).toContainText('Radio groups');
  await expect(types).toContainText('multi-select dropdowns');
  await expect(types).toContainText('200 supported fields');
  await expect(types).toContainText('PDF field: applicant_name');
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('10 MB');
  await expect(requirements).toContainText('30 pages');
  await expect(requirements).toContainText('standard Latin PDF font');
  await expect(requirements).toContainText('can invalidate');
  await expect(page.locator('section[aria-labelledby="keep-editable"]')).toContainText('not flattened');
  await expect(page.locator('section[aria-labelledby="keep-editable"]')).toContainText('still contained all 4 fields');

  // Steps quote the real controls; failures quote the workspace messages verbatim.
  const steps = page.locator('.fp-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Form fields');
  await expect(steps).toContainText('Save filled PDF');
  await expect(steps).toContainText('-filled.pdf');
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a PDF with standard interactive form fields.');
  await expect(failures).toContainText('This PDF has no supported editable fields.');
  await expect(failures).toContainText('Choose a PDF no larger than 10 MB.');
  await expect(failures).toContainText('Use a PDF or selection with no more than 30 pages.');
  await expect(failures).toContainText('Choose a PDF with no more than 200 supported fields.');
  await expect(failures).toContainText('This PDF is encrypted. Choose an unlocked copy and try again.');

  // Visible FAQs and structured data align 1:1 (this tool currently resolves to none).
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (visibleQuestions.length) {
    const jsonLd = JSON.parse(jsonLdText!);
    const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(visibleAnswers).toEqual([]);
  }

  expect(uploads).toEqual([]);
});

test('fill-pdf-form worked example replays through the real controls and reads back in pdf-lib', async ({ page }) => {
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
    await expect(page.locator('.fp-table')).toBeVisible();
    await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText(TYPED);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for fill-pdf-form stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/fill-pdf-form/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fp-table')).toHaveCount(0);
});
