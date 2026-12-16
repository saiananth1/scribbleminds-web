import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: probe-generated 1-page PDF (.scratch/flatten-pdf-probe/probe.mjs).
// Input carries three completed fields (applicant_name="Alex Morgan", agree ticked,
// office="South") with saved appearances, plus a Link and a Text annotation. The
// flattened file is the probe's mirror of this tool's form-mode branch. Byte counts
// and read-backs below are the probe's measured results.
const exampleInput = fileURLToPath(new URL('./fixtures/examples/flatten-pdf/completed-form.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('./fixtures/examples/flatten-pdf/completed-form-flattened.pdf', import.meta.url));
const INPUT_BYTES = 4010;
const OUTPUT_BYTES = 4037;
const LINK_URL = 'https://example.com/application-help';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadFlattened(page: Page) {
  const link = page.getByRole('link', { name: /Download PDF/ });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { filename: download.suggestedFilename(), bytes: await readFile((await download.path())!) };
}

// pdf-lib view of page annotations. After flattening, the Annots array still holds
// refs to removed widget objects; those read back as '(removed)' here, while a
// reader (pdf.js) simply returns the surviving Link/Text annotations.
function annotSubtypes(doc: PDFDocument) {
  const subtypes: string[] = [];
  for (const page of doc.getPages()) {
    for (const ref of page.node.Annots()?.asArray() ?? []) {
      const dict = doc.context.lookupMaybe(ref, PDFDict);
      subtypes.push(dict ? (dict.get(PDFName.of('Subtype'))?.toString() ?? '(no-subtype)') : '(removed)');
    }
  }
  return subtypes;
}

async function pdfjsRead(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      return {
        text: content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '),
        itemCount: content.items.length,
        annotations: await page.getAnnotations(),
        viewport: page.getViewport({ scale: 1 }),
      };
    }));
    return { numPages: doc.numPages, pages, fields: await doc.getFieldObjects() };
  } finally {
    await task.destroy();
  }
}

test('flatten-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/flatten-pdf/');
});

test('flatten-pdf test fixture runs through the real controls in both modes, with refusal for a field-less PDF', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Form mode: fields gone, answers become searchable page text, Link/Text survive.
  await page.goto('/pdf-tools/flatten-pdf/');
  await pickPdf(page, await readFile(exampleInput), 'completed-form.pdf');
  await page.getByLabel(/Make form entries permanent/).check();
  await page.getByRole('button', { name: 'Flatten PDF', exact: true }).click();
  await expect(page.locator('.result-note')).toContainText('1 page · form entries permanent, text still searchable', { timeout: 60_000 });

  const formOut = await downloadFlattened(page);
  expect(formOut.filename).toBe('completed-form-flattened.pdf');
  expect(formOut.bytes.length).toBeGreaterThan(0);
  const formDoc = await PDFDocument.load(formOut.bytes);
  expect(formDoc.getPageCount()).toBe(1);
  expect(formDoc.getPage(0).getSize()).toMatchObject({ width: 400, height: 500 });
  expect(formDoc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)).toBeUndefined();
  expect(annotSubtypes(formDoc)).toEqual(['(removed)', '(removed)', '(removed)', '/Link', '/Text']);
  const formRead = await pdfjsRead(formOut.bytes);
  expect(formRead.fields).toBeNull();
  expect(formRead.pages[0].text).toContain('Original PDF text');
  expect(formRead.pages[0].text).toContain('Alex Morgan');
  expect(formRead.pages[0].text).toContain('South');
  expect(formRead.pages[0].annotations.map((a) => a.subtype)).toEqual(['Link', 'Text']);
  expect(formRead.pages[0].annotations[0]).toMatchObject({ subtype: 'Link', url: LINK_URL });

  // Image mode: fresh image-only copy — no text items, no annotations, no fields.
  await page.goto('/pdf-tools/flatten-pdf/');
  await pickPdf(page, await readFile(exampleInput), 'completed-form.pdf');
  await page.getByLabel(/Render pages as images/).check();
  await page.getByRole('button', { name: 'Flatten PDF', exact: true }).click();
  await expect(page.locator('.result-note')).toContainText('1 page · rendered as images, no selectable text', { timeout: 60_000 });

  const imageOut = await downloadFlattened(page);
  expect(imageOut.filename).toBe('completed-form-flattened.pdf');
  expect(imageOut.bytes.length).toBeGreaterThan(0);
  const imageDoc = await PDFDocument.load(imageOut.bytes);
  expect(imageDoc.getPageCount()).toBe(1);
  expect(imageDoc.getPage(0).getSize()).toMatchObject({ width: 400, height: 500 });
  const imageRead = await pdfjsRead(imageOut.bytes);
  expect(imageRead.fields).toBeNull();
  expect(imageRead.pages[0].itemCount).toBe(0);
  expect(imageRead.pages[0].annotations).toHaveLength(0);

  // Form mode refuses a PDF with no standard fields, with the published message.
  const plain = await PDFDocument.create();
  plain.addPage([400, 500]);
  await page.goto('/pdf-tools/flatten-pdf/');
  await pickPdf(page, await plain.save(), 'plain.pdf');
  await page.getByRole('button', { name: 'Flatten PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('This PDF has no standard form fields. Choose Render pages as images for a static copy.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('flatten-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/flatten-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for flatten-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/flatten-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fl-table')).toHaveCount(0);
});
