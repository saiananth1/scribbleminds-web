import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { hasUnembeddedPdfFonts, validatePdfA2bStructure } from '../src/tools/office/pdfa-validate';

// Test fixture: tests/fixtures/examples/pdf-to-pdfa/meeting.pdf, a byte-identical copy of
// tests/fixtures/examples/word-to-pdf/meeting.pdf (13,638 bytes, 2 pages). There is no
// downloadable example on this page, so the landing claims only what the fixture itself
// proves (see the worked-example section) and the live replay below re-runs the real
// conversion through the real controls, asserting the PDF/A markers on the output bytes.
// Serial: the live conversion loads the ~243 MB / ~1.3 GB LibreOffice WASM engine.
test.describe.configure({ mode: 'serial' });

const examplePdf = fileURLToPath(new URL('./fixtures/examples/pdf-to-pdfa/meeting.pdf', import.meta.url));
const sourcePdf = fileURLToPath(new URL('./fixtures/examples/word-to-pdf/meeting.pdf', import.meta.url));
const pdfMime = 'application/pdf';

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Run control per the browser-workflow markup: [data-wb-run], falling back to [data-run].
function runControl(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

// Font dictionary names as parsed by pdf-lib (same scan as .scratch/pdf-to-pdfa-probe/probe.mjs).
function fontNames(doc: Awaited<ReturnType<typeof PDFDocument.load>>) {
  const names: string[] = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && object.get(PDFName.of('Type')) === PDFName.of('Font')) {
      const base = object.lookup(PDFName.of('BaseFont'));
      if (base) names.push(String(base));
    }
  }
  return names;
}

// Independent pdf.js text read (same approach as the odt landing spec).
async function readPdfPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  let done = false;
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

// Raw latin1 text plus every FlateDecode stream inflated, so the XMP packet is readable
// whether the export stored it plain or compressed.
function readableText(bytes: Buffer) {
  const raw = bytes.toString('latin1');
  const parts = [raw];
  let cursor = 0;
  for (;;) {
    const start = raw.indexOf('stream', cursor);
    if (start < 0) break;
    const dataStart = start + 'stream'.length + (raw.startsWith('\r\n', start + 6) ? 2 : 1);
    const end = raw.indexOf('endstream', dataStart);
    if (end < 0) break;
    const segment = bytes.subarray(dataStart, end);
    if (segment.length > 0 && segment.length <= 2 * 1024 * 1024) {
      try {
        parts.push(inflateSync(segment).toString('latin1'));
      } catch {
        // Not a Flate stream (e.g. an image): the raw bytes above already cover it.
      }
    }
    cursor = end + 'endstream'.length;
  }
  return parts.join('\n');
}

test('pdf-to-pdfa landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-to-pdfa/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-to-pdfa\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PDF to PDF/A', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'worked-example', 'pdfa-checks', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .pa-guide: the workspace chrome and definition copy outside this
  // section are not part of this landing copy.) Detail stays in closed <details>.
  const guideText = (await page.locator('.pa-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'never uploaded',
    'not uploaded',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.pa-guide a[href^="/examples/"], .pa-guide [href$=".pdf"], .pa-guide [href$=".odt"]')).toHaveCount(0);
  await expect(page.locator('.pa-technical:not([open])')).toHaveCount(7);
  await expect(page.locator('.pa-technical[open]')).toHaveCount(0);

  // The published fixture really is the word-to-pdf fixture, with the structure the
  // worked example describes: ordinary PDF 1.7, 2 pages, embedded subset fonts.
  const publishedPdf = await readFile(examplePdf);
  expect(publishedPdf.equals(await readFile(sourcePdf))).toBe(true);
  expect(publishedPdf.length).toBe(13638);
  expect(publishedPdf.subarray(0, 8).toString('latin1')).toBe('%PDF-1.7');
  const rawText = publishedPdf.toString('latin1');
  expect(rawText).not.toContain('/Encrypt');
  expect(rawText).not.toContain('OutputIntents');
  expect(rawText.toLowerCase()).not.toContain('pdfaid');
  expect(rawText).toContain('FontFile');
  const fixtureDoc = await PDFDocument.load(publishedPdf);
  expect(fixtureDoc.getPageCount()).toBe(2);
  for (const fixturePage of fixtureDoc.getPages()) {
    expect(fixturePage.getSize()).toMatchObject({ width: 612, height: 792 });
    expect(fixturePage.getRotation().angle).toBe(0);
  }
  expect(hasUnembeddedPdfFonts(fixtureDoc)).toBe(false);
  expect(fontNames(fixtureDoc)).toEqual(
    expect.arrayContaining(['/CAAAAA+Caladea-Regular', '/BAAAAA+Carlito-Bold']),
  );
  const fixturePages = await readPdfPages(publishedPdf);
  expect(fixturePages).toHaveLength(2);
  expect(fixturePages[0]).toContain('Scribbleminds Meeting Notes');
  expect(fixturePages[0]).toContain('Café summary line for the word conversion check.');
  for (const word of ['Reyes, Amelia', 'Lisbon', 'Jonas', 'Oslo']) {
    expect(fixturePages[0]).toContain(word);
  }
  expect(fixturePages[1]).toContain('Second page closing line.');

  // Steps quote the real controls and the first-run engine cost.
  const steps = page.locator('.pa-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Convert to PDF/A-2b');
  await expect(steps).toContainText('243 MB');
  await expect(steps).toContainText('1.3 GB');
  await expect(steps).toContainText('Download PDF/A');
  await expect(page.locator('section[aria-labelledby="convert-steps"] a[href$="/pdf-tools/unlock-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="convert-steps"] a[href$="/pdf-tools/pdf-ocr/"]')).toBeVisible();

  // Worked example names the fixture's proven parts.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('13,638-byte');
  await expect(example).toContainText('Scribbleminds Meeting Notes');
  await expect(example).toContainText('Café summary line for the word conversion check.');
  await expect(example).toContainText('Reyes, Amelia');
  await expect(example).toContainText('Lisbon');
  await expect(example).toContainText('Second page closing line.');
  await expect(example).toContainText('Caladea');
  await expect(example).toContainText('Carlito');

  // Checks section states the in-tool gate exactly as coded, with no compliance
  // guarantee and the veraPDF recommendation from the definition copy.
  const checks = page.locator('section[aria-labelledby="pdfa-checks"]');
  await expect(checks).toContainText('PDF/A-2b-targeted exports checked structurally in-tool');
  await expect(checks).toContainText('%PDF-1.7');
  await expect(checks).toContainText('OutputIntents');
  await expect(checks).toContainText('pdfaid');
  await expect(checks).toContainText('FontFile2');
  await expect(checks).toContainText('no compliance guarantee');
  await expect(checks).toContainText('Use a dedicated validator such as veraPDF to verify compliance for an archive submission.');
  await expect(checks).toContainText('up to 30 pages');
  await expect(checks).toContainText('no selectable text or interactive fields');

  // Requirements carry the verified caps: .pdf only, 1 file, 10 MB, %PDF- header
  // check, password rejection, the 30-page image-rebuild limit, same-stem output.
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('One .pdf file up to 10 MB');
  await expect(requirements).toContainText('10 MB (10 × 1,024 × 1,024 bytes)');
  await expect(requirements).toContainText('No separate page cap is set for the direct export');
  await expect(requirements).toContainText('30-page limit applies only');
  await expect(requirements).toContainText('Password-protected documents are rejected');
  await expect(requirements).toContainText('meeting-pdfa.pdf');
  await expect(requirements).toContainText('my.report-pdfa.pdf');

  // Failure messages are quoted verbatim (definition processorMessages plus the
  // hard-coded 30-page split message), inside the closed <details> entries
  // (read via textContent: closed details are not rendered).
  const failuresText = (await page.locator('section[aria-labelledby="if-it-fails"]').textContent())!;
  for (const message of [
    'This file could not be converted. Choose a valid, unlocked .pdf file.',
    'This PDF is password-protected. Unlock it first — try Unlock PDF — then convert the unlocked copy.',
    'The archival export did not pass structural validation for PDF/A-2b, so no file was produced. Try Make searchable (OCR) for scanned pages, or a simpler source PDF.',
    'This PDF needs an image-based archival copy. Split it into files of up to 30 pages and try again.',
    'The conversion engine failed to load. Check your connection and try again.',
    'Choose a PDF file to continue.',
  ]) {
    expect(failuresText).toContain(message);
  }

  // Visible FAQs and structured data align 1:1.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);

  expect(uploads).toEqual([]);
});

test('pdf-to-pdfa test fixture runs through the real controls: meeting.pdf to meeting-pdfa.pdf, PDF/A markers and page count verified', async ({ page }) => {
  test.setTimeout(600_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/pdf-to-pdfa/');

  const fixtureBytes = await readFile(examplePdf);
  const sourcePageCount = (await PDFDocument.load(fixtureBytes)).getPageCount();

  await choose(page, 'meeting.pdf', fixtureBytes, pdfMime);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');

  const run = runControl(page);
  await expect(run.first()).toContainText('Convert to PDF/A-2b');
  await run.first().click();

  const link = page.getByRole('link', { name: 'Download PDF/A meeting-pdfa.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 240_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('meeting-pdfa.pdf');

  const pdfBytes = await readFile((await download.path())!);
  expect(pdfBytes.subarray(0, 8).toString('latin1')).toBe('%PDF-1.7');
  // The tool's own structural gate passes on the downloaded bytes...
  expect(validatePdfA2bStructure(new Uint8Array(pdfBytes))).toEqual([]);
  const outputDoc = await PDFDocument.load(pdfBytes);
  expect(hasUnembeddedPdfFonts(outputDoc)).toBe(false);
  // ...and independently, the output carries the PDF/A-2b markers (plain or
  // Flate-compressed XMP) and keeps the source page count.
  const text = readableText(pdfBytes);
  expect(text).toContain('OutputIntents');
  expect(text).toMatch(/pdfaid:part(?:\s*=\s*["']2["']|\s*>\s*2\s*<)/);
  expect(text).toMatch(/pdfaid:conformance(?:\s*=\s*["']B["']|\s*>\s*B\s*<)/);
  expect(outputDoc.getPageCount()).toBe(sourcePageCount);
  const pages = await readPdfPages(pdfBytes);
  expect(pages).toHaveLength(sourcePageCount);
  expect(apiTraffic).toEqual([]);
});

test('pdf-to-pdfa refusal paths: wrong type, oversize and bad bytes named .pdf produce no download', async ({ page }) => {
  test.setTimeout(600_000);
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/pdf-to-pdfa/');

  // Wrong type is refused at pick time, before any conversion can run.
  await choose(page, 'notes.txt', Buffer.from('plain text is not a pdf'), 'text/plain');
  await expect(page.locator('[data-group-error]').filter({ hasText: 'is not a supported file type' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF\/A/ })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await page.goto('/pdf-tools/pdf-to-pdfa/');
  await choose(page, 'big.pdf', Buffer.alloc(11 * 1024 * 1024, 0), pdfMime);
  await expect(page.locator('[data-group-error]').filter({ hasText: /exceeds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF\/A/ })).toHaveCount(0);

  // Bytes that do not start %PDF-, named .pdf, fail the header check before the
  // engine loads, with the definition's invalid message verbatim in the alert region.
  await page.goto('/pdf-tools/pdf-to-pdfa/');
  await choose(page, 'fake.pdf', Buffer.from('not a pdf at all, whatever the name says'), pdfMime);
  await runControl(page).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .pdf file.' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download PDF\/A/ })).toHaveCount(0);
  expect(posts).toEqual([]);
});

test('pdf-to-pdfa landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-to-pdfa/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-to-pdfa stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-to-pdfa/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pa-guide')).toHaveCount(0);
});
