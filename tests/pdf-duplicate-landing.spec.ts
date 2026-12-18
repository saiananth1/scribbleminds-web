import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Probe fixtures (see .scratch/pdf-duplicate-probe/probe.mjs, mirroring the
// pdf-duplicate branch in src/tools/suite/pdf-workbench-suite.ts — same pdf-lib
// version as the browser bundle): notes-input.pdf is a generated 3-page PDF
// (2,443 bytes; 612 x 792, 420 x 595 rotated 90deg, 842 x 595) carrying a URI
// link and an internal link on page 1, a text annotation on page 2 and a form
// text field on page 3. notes-duplicate-output.pdf beside it is the probe
// download: 2,102 bytes, 6 pages interleaved Alpha Alpha Bravo Bravo Charlie
// Charlie, twins sharing copied content/annotation objects, the internal
// link destination pointing outside the output page tree, and no AcroForm.
const exampleInput = fileURLToPath(new URL('./fixtures/examples/pdf-duplicate/notes-input.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('./fixtures/examples/pdf-duplicate/notes-duplicate-output.pdf', import.meta.url));
const TEXTS = ['Alpha page one', 'Bravo page two', 'Charlie page three'];
const SIZES = [[612, 792], [420, 595], [842, 595]];

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

/** Extract per-page text with pdfjs-dist, as in the csv-to-pdf spec. */
async function pdfjsTexts(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => {
      const page = await pdf.getPage(i + 1);
      const content = await page.getTextContent();
      return content.items
        .filter((item) => 'str' in item)
        .map((item) => item.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    }));
  } finally {
    await task.destroy();
  }
}

type LoadedDoc = Awaited<ReturnType<typeof PDFDocument.load>>;

function annotsOf(doc: LoadedDoc, pageIndex: number): PDFArray | undefined {
  const annots = doc.getPage(pageIndex).node.lookup(PDFName.of('Annots'));
  return annots instanceof PDFArray ? annots : undefined;
}

function annotRefs(doc: LoadedDoc, pageIndex: number) {
  const annots = annotsOf(doc, pageIndex);
  if (!annots) return [];
  return Array.from({ length: annots.size() }, (_, i) => annots.get(i).toString());
}

function annotDicts(doc: LoadedDoc, pageIndex: number): PDFDict[] {
  const annots = annotsOf(doc, pageIndex);
  if (!annots) return [];
  return Array.from({ length: annots.size() }, (_, i) => annots.lookup(i) as PDFDict);
}

async function expectDoubled(bytes: Buffer) {
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBe(6);
  expect(doc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; }))
    .toEqual([SIZES[0], SIZES[0], SIZES[1], SIZES[1], SIZES[2], SIZES[2]]);
  expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 90, 90, 0, 0]);
  expect(await pdfjsTexts(bytes)).toEqual([TEXTS[0], TEXTS[0], TEXTS[1], TEXTS[1], TEXTS[2], TEXTS[2]]);

  // Twins list the same annotation objects; the URI link survives, the
  // internal destination does not resolve to an output page, and the fresh
  // output catalog carries no AcroForm.
  const pageRefs = doc.getPages().map((p) => p.ref.toString());
  expect(new Set(pageRefs).size).toBe(6);
  expect(annotRefs(doc, 0)).toEqual(annotRefs(doc, 1));
  expect(annotRefs(doc, 0)).toHaveLength(2);
  expect(annotRefs(doc, 2)).toEqual(annotRefs(doc, 3));
  expect(annotRefs(doc, 4)).toEqual(annotRefs(doc, 5));
  const firstPageAnnots = annotDicts(doc, 0);
  const uris = firstPageAnnots.map((d) => {
    const uri = (d.lookup(PDFName.of('A')) as PDFDict | undefined)?.lookup(PDFName.of('URI'));
    // Copied output carries the URI as a name object; decodeText unescapes it either way.
    return typeof (uri as PDFString | undefined)?.decodeText === 'function'
      ? (uri as PDFString).decodeText()
      : undefined;
  });
  expect(uris).toContain('https://example.org/alpha');
  const internal = firstPageAnnots.find((d) => d.lookup(PDFName.of('Dest')) !== undefined);
  expect(internal).toBeTruthy();
  const destTarget = (internal!.lookup(PDFName.of('Dest')) as PDFArray).get(0).toString();
  expect(pageRefs).not.toContain(destTarget);
  expect(doc.catalog.lookup(PDFName.of('AcroForm'))).toBeUndefined();
  return doc;
}

/** Hand-crafted PDF whose page tree is empty (Kids [], Count 0). */
function zeroPagePdf() {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [] /Count 0 >>'];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// This slug is a WorkbenchWorkflow tool (suite 'pdf'), so the run button is
// [data-wb-run] ("Duplicate Pages"), not BrowserWorkflow's [data-run]. Its
// liveRun is false: choosing a file only stages the workspace, so the run
// button must be clicked explicitly.
async function runAndDownload(page: Page) {
  const run = page.locator('[data-wb-run]');
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Exported 6 pages.', { timeout: 60_000 });
  await expect(page.locator('.wb-stamp-title')).toHaveText('PDF ready');
  await expect(page.locator('[data-wb-output]')).toBeHidden();
  await expect(run).toBeEnabled();
  const link = page.getByRole('link', { name: 'Download notes-input-duplicate.pdf', exact: true });
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.height).toBeLessThanOrEqual(56);
  const secondary = page.locator('.wb-pdf-result .editor-secondary-row');
  await expect(secondary).toBeVisible();
  await expect(secondary.getByRole('button', { name: 'Export As', exact: true })).toBeVisible();
  await expect(secondary.getByRole('button', { name: /^Print result/ })).toBeVisible();
  await expect(secondary.getByRole('button', { name: 'Delete result', exact: true })).toBeVisible();
  return download(page, link);
}

test('pdf-duplicate landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-duplicate/');
});

test('pdf-duplicate test fixtures match the probe: 3 pages in, 6 pages out in interleaved pairs', async () => {
  const inputBytes = await readFile(exampleInput);
  const outputBytes = await readFile(exampleOutput);
  expect(inputBytes.length).toBe(2443);
  expect(outputBytes.length).toBe(2102);
  expect(outputBytes.subarray(0, 4).toString('ascii')).toBe('%PDF');

  const inputDoc = await PDFDocument.load(inputBytes);
  expect(inputDoc.getPageCount()).toBe(3);
  expect(inputDoc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; })).toEqual(SIZES);
  expect(await pdfjsTexts(inputBytes)).toEqual(TEXTS);
  expect(inputDoc.getTitle()).toBe('Duplication fixture');

  const outputDoc = await expectDoubled(outputBytes);
  expect(outputDoc.getTitle()).toBeUndefined();
  expect(outputDoc.getAuthor()).toBeUndefined();
  expect(outputDoc.getProducer()).toBe('pdf-lib (https://github.com/Hopding/pdf-lib)');
});

test('test fixture runs through the real controls: doubled pairs, shared twin objects, refusals', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the real controls: 3 pages in, 6 out, pairs in
  // order with sizes and rotation preserved.
  await page.goto('/pdf-tools/pdf-duplicate/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const result = await runAndDownload(page);
  expect(result.name).toBe('notes-input-duplicate.pdf');
  expect(result.bytes.subarray(0, 4).toString('ascii')).toBe('%PDF');
  await expectDoubled(result.bytes);

  // Non-PDF bytes named .pdf: refused with the published message, no download.
  await page.goto('/pdf-tools/pdf-duplicate/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Could not read "notes.pdf" as an unlocked PDF.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // A PDF with an empty page tree loads as zero pages and hits the guard.
  await page.goto('/pdf-tools/pdf-duplicate/');
  await page.locator('input[type=file]').setInputFiles({ name: 'zero.pdf', mimeType: 'application/pdf', buffer: zeroPagePdf() });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('No pages matched that selection.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('pdf-duplicate landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-duplicate/');
    await expectPublicGuide(page);
    await expect(page.locator('.guide-tip')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-duplicate stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-duplicate/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pd-section')).toHaveCount(0);
});
