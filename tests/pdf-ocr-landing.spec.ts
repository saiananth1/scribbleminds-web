import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

// Published worked example: an image-only 1-page PDF (no text layer) whose page
// picture reads "SAMPLE INVOICE 1482". The landing shows that picture beside the
// text the tool adds. Recognition was verified with the repo's tesseract.js
// settings in Node (exact string, raw and 3x-upscaled PNG) and the browser path
// is already asserted by tests/advanced-pdf.spec.ts; the replay below re-runs
// the published example through the live controls.
const examplePdf = fileURLToPath(new URL('../public/examples/pdf-ocr/scanned-invoice.pdf', import.meta.url));
const examplePng = fileURLToPath(new URL('../public/examples/pdf-ocr/scanned-invoice.png', import.meta.url));
const recognizedText = 'SAMPLE INVOICE 1482';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const download = await pending;
  return { filename: download.suggestedFilename(), bytes: await readFile((await download.path())!) };
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    return await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
    }));
  } finally {
    await task.destroy();
  }
}

async function textPdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  return pdf.save();
}

async function manyPagesPdf(pages: number) {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) pdf.addPage([200, 200]);
  return pdf.save();
}

test('pdf-ocr landing shows the worked example, already-searchable rule, accuracy limits and settings, with 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-ocr/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-ocr\/$/);
  await expect(page.getByRole('heading', { name: 'Make PDF Searchable', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool link.
  for (const id of ['worked-example', 'already-searchable', 'accuracy-limits', 'settings-limits', 'ocr-steps']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: the scan picture beside the verified recognized text.
  const example = page.locator('.ocr-example');
  await expect(example.locator('img')).toHaveAttribute('src', '/examples/pdf-ocr/scanned-invoice.png');
  await expect(example).toContainText(recognizedText);
  await expect(example).toContainText('scanned-invoice-searchable.pdf');
  await expect(page.locator('a[href="/examples/pdf-ocr/scanned-invoice.pdf"]')).toBeVisible();

  // The published example really is a picture-only scan: 960x240 page image, no text layer.
  await expect(sharp(await readFile(examplePng)).metadata()).resolves.toMatchObject({ format: 'png', width: 960, height: 240 });
  const published = await readFile(examplePdf);
  expect(published.length).toBeGreaterThan(0);
  expect(await readText(published)).toEqual(['']);
  const task = getDocument({ data: new Uint8Array(published) });
  try {
    expect((await task.promise).numPages).toBe(1);
  } finally {
    await task.destroy();
  }

  // Already-searchable rule, accuracy caveats and fixed settings quote the tool's own limits.
  await expect(page.locator('section[aria-labelledby="already-searchable"]')).toContainText('already contain selectable text');
  await expect(page.locator('section[aria-labelledby="accuracy-limits"]')).toContainText('Handwriting');
  await expect(page.locator('section[aria-labelledby="accuracy-limits"]')).toContainText('Silent errors');
  const limits = page.locator('section[aria-labelledby="settings-limits"] .ocr-rows');
  await expect(limits).toContainText('10 MB');
  await expect(limits).toContainText('10 pages');
  await expect(limits).toContainText('English only');
  await expect(limits).toContainText('216 dpi');
  await expect(limits).toContainText('2,800 px');
  await expect(limits).toContainText('120 seconds');
  const steps = page.locator('.ocr-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Recognize text');
  await expect(steps).toContainText('Download PDF');

  // This tool defines no FAQs: no visible FAQ list and no FAQPage structured data.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBeUndefined();

  expect(uploads).toEqual([]);
});

test('pdf-ocr worked example replays through the real controls: invisible text layer, already-searchable and page-cap refusals', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/pdf-tools/pdf-ocr/');
  await pickPdf(page, await readFile(examplePdf), 'scanned-invoice.pdf');
  await page.getByRole('button', { name: 'Recognize text', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible({ timeout: 60_000 });

  const { filename, bytes } = await downloadPdf(page);
  expect(filename).toBe('scanned-invoice-searchable.pdf');
  expect(await readText(bytes)).toEqual([recognizedText]);

  // The added text is an invisible layer over the unchanged picture (rendering mode 3),
  // matching the processor behaviour asserted in tests/advanced-pdf.spec.ts.
  const output = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await output.promise;
    const page1 = await document.getPage(1);
    const operators = await page1.getOperatorList();
    expect(operators.argsArray[operators.fnArray.indexOf(OPS.setTextRenderingMode)]).toEqual([3]);
  } finally {
    await output.destroy();
  }

  // A born-digital PDF with selectable text is refused, not re-read.
  await page.goto('/pdf-tools/pdf-ocr/');
  await pickPdf(page, await textPdf());
  await page.getByRole('button', { name: 'Recognize text', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('already contain selectable text');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  // Over the 10-page cap: refused with the published message before any reading.
  await page.goto('/pdf-tools/pdf-ocr/');
  await pickPdf(page, await manyPagesPdf(11));
  await page.getByRole('button', { name: 'Recognize text', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('no more than 10 pages');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('pdf-ocr landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-ocr/');
    await expect(page.locator('.ocr-example')).toBeVisible();
    await expect(page.locator('.ocr-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-ocr stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-ocr/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ocr-example')).toHaveCount(0);
});
