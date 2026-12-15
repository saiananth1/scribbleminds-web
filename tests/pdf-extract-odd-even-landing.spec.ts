import { expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Probe fixtures (see .scratch/pdf-extract-odd-even-probe/probe.mjs, mirroring the
// pdf-extract-odd-even branch in src/tools/suite/pdf-workbench-suite.ts — same
// pdf-lib version as the browser bundle): notes-input.pdf is a generated 5-page
// PDF (2,883 bytes; 612 x 792, 420 x 595 rotated 90deg, 842 x 595, 595 x 842,
// 612 x 612) carrying a URI link and an internal link on page 1, a text
// annotation on page 2 and a form text field on page 3. notes-odd-output.pdf
// (2,273 bytes, pages 1/3/5) and notes-even-output.pdf (1,176 bytes, pages 2/4)
// beside it are the probe downloads: the odd output keeps the first page's
// URI link but its internal destination points outside the odd page tree, and
// neither output catalog carries an AcroForm. Both downloads share the same
// suggested filename; the choice is not encoded in the name.
const exampleInput = fileURLToPath(new URL('./fixtures/examples/pdf-extract-odd-even/notes-input.pdf', import.meta.url));
const exampleOdd = fileURLToPath(new URL('./fixtures/examples/pdf-extract-odd-even/notes-odd-output.pdf', import.meta.url));
const exampleEven = fileURLToPath(new URL('./fixtures/examples/pdf-extract-odd-even/notes-even-output.pdf', import.meta.url));
const TEXTS = ['Alpha page one', 'Bravo page two', 'Charlie page three', 'Delta page four', 'Echo page five'];
const SIZES = [[612, 792], [420, 595], [842, 595], [595, 842], [612, 612]];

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

async function expectOdd(bytes: Buffer) {
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBe(3);
  expect(doc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; }))
    .toEqual([SIZES[0], SIZES[2], SIZES[4]]);
  expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 0]);
  expect(await pdfjsTexts(bytes)).toEqual([TEXTS[0], TEXTS[2], TEXTS[4]]);

  // Source page 1's URI link survives; its internal destination (source
  // page 2, dropped here) does not resolve to an odd-output page. The form
  // widget from source page 3 is present on the Charlie page, but the fresh
  // output catalog carries no AcroForm.
  const pageRefs = doc.getPages().map((p) => p.ref.toString());
  expect(new Set(pageRefs).size).toBe(3);
  expect(annotRefs(doc, 0)).toHaveLength(2);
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
  expect(annotRefs(doc, 1)).toHaveLength(1);
  expect(annotDicts(doc, 1)[0].get(PDFName.of('Subtype'))?.toString()).toBe('/Widget');
  expect(doc.catalog.lookup(PDFName.of('AcroForm'))).toBeUndefined();
  return doc;
}

async function expectEven(bytes: Buffer) {
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBe(2);
  expect(doc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; }))
    .toEqual([SIZES[1], SIZES[3]]);
  expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([90, 0]);
  expect(await pdfjsTexts(bytes)).toEqual([TEXTS[1], TEXTS[3]]);

  // Source page 2's text note survives on the even output's first page.
  expect(annotRefs(doc, 0)).toHaveLength(1);
  const note = annotDicts(doc, 0)[0];
  expect(note.get(PDFName.of('Subtype'))?.toString()).toBe('/Text');
  expect((note.get(PDFName.of('Contents')) as PDFString).decodeText()).toBe('Probe note on page two');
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

/** Deterministic one-page PDF: its only page is page 1 (odd), so Even matches nothing. */
async function singlePagePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  page.drawText('Alpha page one', { x: 48, y: 720, size: 14, font });
  return Buffer.from(await doc.save());
}

// This slug is a WorkbenchWorkflow tool (suite 'pdf'), so the run button is
// [data-wb-run] ("Extract Pages"), not BrowserWorkflow's [data-run]. Its
// liveRun is false: choosing a file only stages the workspace, so the run
// button must be clicked explicitly. The kept set is the <select> named
// "parity" (values "odd"/"even", starting on "odd").
async function runAndDownload(page: Page, parity: 'odd' | 'even', expectedMeta: string) {
  const paritySelect = page.locator('select[name="parity"]');
  await expect(paritySelect).toBeVisible();
  if (parity === 'even') {
    await paritySelect.selectOption('even');
    await expect(paritySelect).toHaveValue('even');
  } else {
    await expect(paritySelect).toHaveValue('odd');
  }
  const run = page.locator('[data-wb-run]');
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText(expectedMeta, { timeout: 60_000 });
  await expect(run).toBeEnabled();
  // Odd and even downloads share this filename; the parity is not in the name.
  const link = page.getByRole('link', { name: 'Download notes-input-extract-odd-even.pdf', exact: true });
  await expect(link).toBeVisible();
  return download(page, link);
}

test('pdf-extract-odd-even landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-extract-odd-even/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-extract-odd-even\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Extract Odd or Even PDF Pages');

  // Section shell: section headings focusable, back-to-tool links.
  for (const id of ['parity-order', 'parity-steps', 'kept-page-copying', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No trust phrases and no downloadable examples in the guide; the one
  // details block stays closed.
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads/i,
  );
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.oe-technical:not([open])')).toHaveCount(1);

  // Worked example: 5 pages in, odd 3 / even 2 out, sizes, rotation, byte sizes.
  const order = page.locator('section[aria-labelledby="parity-order"]');
  await expect(order).toContainText('Alpha, Charlie, Echo');
  await expect(order).toContainText('Bravo, Delta');
  await expect(order).toContainText('612 × 792');
  await expect(order).toContainText('420 × 595');
  await expect(order).toContainText('842 × 595');
  await expect(order).toContainText('595 × 842');
  await expect(order).toContainText('612 × 612');
  await expect(order).toContainText('2,883 bytes');
  await expect(order).toContainText('2,273-byte');
  await expect(order).toContainText('1,176-byte');
  await expect(order).toContainText('notes-input-extract-odd-even.pdf');
  await expect(order).toContainText('Exported 3 page(s).');
  await expect(order).toContainText('Exported 2 page(s).');
  await expect(order).toContainText('my.notes-extract-odd-even.pdf');
  await expect(order).toContainText('document-extract-odd-even.pdf');
  await expect(order).toContainText('first page in the file');

  // Steps quote the real controls, the parity choices verbatim and the
  // fixed (non-live) run behaviour.
  const steps = page.locator('.oe-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Pages to keep');
  await expect(steps).toContainText('Odd pages (1, 3, 5');
  await expect(steps).toContainText('Even pages (2, 4, 6');
  await expect(steps).toContainText('Extract Pages');
  await expect(steps).toContainText('does not run the tool on its');
  await expect(steps).toContainText('-extract-odd-even.pdf');

  // Copying semantics: annotations/link/form/metadata behaviour from the probe.
  const semantics = page.locator('section[aria-labelledby="kept-page-copying"]');
  await expect(semantics).toContainText('stayed turned');
  await expect(semantics).toContainText('not one of the three odd-output pages');
  await expect(semantics).toContainText('registers no form fields');
  await expect(semantics).toContainText('title, author, subject and keywords were blank');
  await expect(semantics).toContainText('external link kept its web address');

  // Failures quote the processor messages verbatim, including the
  // single-page + Even zero-match.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Could not read "notes.pdf" as an unlocked PDF.');
  await expect(failures).toContainText('Choose an unlocked PDF file first.');
  await expect(failures).toContainText('No pages matched that selection.');
  await expect(failures).toContainText('one-page PDF');
  await expect(failures.locator('a[href="/pdf-tools/unlock-pdf/"]')).toBeVisible();

  // Visible FAQs and structured data align 1:1 (both empty for this slug).
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('pdf-extract-odd-even test fixtures match the probe: 5 pages in, 3 odd out and 2 even out', async () => {
  const inputBytes = await readFile(exampleInput);
  const oddBytes = await readFile(exampleOdd);
  const evenBytes = await readFile(exampleEven);
  expect(inputBytes.length).toBe(2883);
  expect(oddBytes.length).toBe(2273);
  expect(evenBytes.length).toBe(1176);
  for (const bytes of [inputBytes, oddBytes, evenBytes]) {
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('%PDF');
  }

  const inputDoc = await PDFDocument.load(inputBytes);
  expect(inputDoc.getPageCount()).toBe(5);
  expect(inputDoc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; })).toEqual(SIZES);
  expect(inputDoc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0, 0, 0]);
  expect(await pdfjsTexts(inputBytes)).toEqual(TEXTS);
  expect(inputDoc.getTitle()).toBe('Odd even fixture');

  const oddDoc = await expectOdd(oddBytes);
  expect(oddDoc.getTitle()).toBeUndefined();
  expect(oddDoc.getAuthor()).toBeUndefined();
  expect(oddDoc.getProducer()).toBe('pdf-lib (https://github.com/Hopding/pdf-lib)');

  const evenDoc = await expectEven(evenBytes);
  expect(evenDoc.getTitle()).toBeUndefined();
  expect(evenDoc.getAuthor()).toBeUndefined();
  expect(evenDoc.getProducer()).toBe('pdf-lib (https://github.com/Hopding/pdf-lib)');
});

test('test fixture runs through the real controls: odd set, even set, shared filename, refusals', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the real controls, odd first (the starting
  // choice): 5 pages in, positions 1/3/5 out.
  await page.goto('/pdf-tools/pdf-extract-odd-even/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const oddResult = await runAndDownload(page, 'odd', 'Exported 3 page(s).');
  expect(oddResult.name).toBe('notes-input-extract-odd-even.pdf');
  expect(oddResult.bytes.subarray(0, 4).toString('ascii')).toBe('%PDF');
  await expectOdd(oddResult.bytes);

  // Same fixture, Pages to keep switched to Even: positions 2/4 out, under
  // the identical download filename.
  await page.goto('/pdf-tools/pdf-extract-odd-even/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const evenResult = await runAndDownload(page, 'even', 'Exported 2 page(s).');
  expect(evenResult.name).toBe('notes-input-extract-odd-even.pdf');
  expect(evenResult.bytes.subarray(0, 4).toString('ascii')).toBe('%PDF');
  await expectEven(evenResult.bytes);

  // Non-PDF bytes named .pdf: refused with the published message, no download.
  await page.goto('/pdf-tools/pdf-extract-odd-even/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Could not read "notes.pdf" as an unlocked PDF.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // A PDF with an empty page tree loads as zero pages and hits the guard.
  await page.goto('/pdf-tools/pdf-extract-odd-even/');
  await page.locator('input[type=file]').setInputFiles({ name: 'zero.pdf', mimeType: 'application/pdf', buffer: zeroPagePdf() });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('No pages matched that selection.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // A one-page PDF has only page 1 (odd), so choosing Even matches nothing.
  await page.goto('/pdf-tools/pdf-extract-odd-even/');
  await page.locator('input[type=file]').setInputFiles({ name: 'one.pdf', mimeType: 'application/pdf', buffer: await singlePagePdf() });
  await page.locator('select[name="parity"]').selectOption('even');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('No pages matched that selection.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('pdf-extract-odd-even landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-extract-odd-even/');
    await expectPublicGuide(page);
    await expect(page.locator('#parity-order')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-extract-odd-even stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-extract-odd-even/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.oe-section')).toHaveCount(0);
});
