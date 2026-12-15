import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Test fixture: tests/fixtures/examples/rtf-to-pdf/memo.rtf, a byte-identical copy of
// tests/fixtures/office/memo.rtf (797 bytes), the file tests/unusual-conversions.spec.ts
// already converts through this tool, asserting the extracted heading and table text.
// No published PDF example lives beside it: there is no downloadable example on this page,
// so the landing claims only what the fixture's own control words prove (see the
// worked-example section) and the live replay below re-runs the real conversion through
// the real controls.
// Serial: the live conversion loads the ~243 MB / ~1.3 GB LibreOffice WASM engine.
test.describe.configure({ mode: 'serial' });

const exampleRtf = fileURLToPath(new URL('./fixtures/examples/rtf-to-pdf/memo.rtf', import.meta.url));
const officeRtf = fileURLToPath(new URL('./fixtures/office/memo.rtf', import.meta.url));
const rtfMime = 'text/rtf';

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose RTF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Run control per the browser-workflow markup: [data-wb-run], falling back to [data-run].
function runControl(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

// Independent pdf.js verification (same approach as tests/unusual-conversions.spec.ts, whose
// RTF test proves heading + table-text extraction from this exact fixture reliable).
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

test('rtf-to-pdf landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/rtf-to-pdf/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/rtf-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert RTF to PDF', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'worked-example', 'rtf-source', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .rt-guide: the workspace chrome and definition copy outside this
  // section are not part of this landing copy.) Detail stays in closed <details>.
  const guideText = (await page.locator('.rt-guide').textContent())!.toLowerCase();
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
  await expect(page.locator('.rt-guide a[href^="/examples/"], .rt-guide [href$=".rtf"], .rt-guide [href$=".pdf"]')).toHaveCount(0);
  await expect(page.locator('.rt-technical:not([open])')).toHaveCount(5);
  await expect(page.locator('.rt-technical[open]')).toHaveCount(0);

  // The published fixture really is the office-suite fixture, with the plain-text
  // control-word structure the worked example describes.
  const publishedRtf = await readFile(exampleRtf);
  expect(publishedRtf.equals(await readFile(officeRtf))).toBe(true);
  expect(publishedRtf.length).toBe(797);
  expect(publishedRtf.subarray(0, 5).toString()).toBe('{\\rtf');
  expect(publishedRtf.subarray(0, 5).toString('hex')).toBe('7b5c727466'); // "{\rtf" magic
  const source = publishedRtf.toString('utf8');
  expect(source).toContain('{\\rtf1\\ansi\\deff0');
  expect(source).toContain('{\\fonttbl{\\f0 Times New Roman;}{\\f1 Arial;}}');
  expect(source).toContain('{\\colortbl;\\red0\\green0\\blue0;}');
  expect(source).toContain('\\paperw12240\\paperh15840');
  expect(source).toContain('\\margl1440\\margr1440\\margt1440\\margb1440');
  expect(source.match(/\\pard/g)).toHaveLength(13);
  expect(source.match(/\\par\b/g)).toHaveLength(4);
  expect(source).toContain('\\pard\\qc\\fs32\\b Scribbleminds RTF Memo\\b0\\par');
  expect(source).toContain('Meeting notes carried over from the rich text original.');
  expect(source).toContain('Second paragraph with reference numbers 40 and 50.');
  expect(source.match(/\\trowd/g)).toHaveLength(3);
  expect(source.match(/\\cell\b/g)).toHaveLength(9);
  expect(source.match(/\\row\b/g)).toHaveLength(3);
  expect(source).toContain('\\cellx3000\\cellx6000\\cellx9000');
  expect(source).toContain('Item');
  expect(source).toContain('Owner');
  expect(source).toContain('Estimate');
  expect(source).toContain('Paper');
  expect(source).toContain('Reyes');
  expect(source).toContain('Pens');
  expect(source).toContain('Amelia');
  expect(source).toContain('Final line to close the memo.');
  // This fixture carries no pictures, embedded objects or stylesheet group.
  expect(source).not.toContain('\\pict');
  expect(source).not.toContain('\\object');
  expect(source).not.toContain('\\stylesheet');

  // Steps quote the real controls and the first-run engine cost.
  const steps = page.locator('.rt-steps');
  await expect(steps).toContainText('Choose RTF');
  await expect(steps).toContainText('Convert RTF to PDF');
  await expect(steps).toContainText('243 MB');
  await expect(steps).toContainText('1.3 GB');
  await expect(steps).toContainText('Download PDF');
  await expect(page.locator('section[aria-labelledby="convert-steps"] a[href="/pdf-tools/odt-to-pdf/"]')).toBeVisible();

  // Worked example names the fixture's proven parts.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('797-byte');
  await expect(example).toContainText('Scribbleminds RTF Memo');
  await expect(example).toContainText('Meeting notes carried over from the rich text original.');
  await expect(example).toContainText('Second paragraph with reference numbers 40 and 50.');
  await expect(example).toContainText('Item');
  await expect(example).toContainText('Reyes');
  await expect(example).toContainText('Final line to close the memo.');

  // Requirements carry the verified caps: .rtf only, 1 file, 10 MB, opening-bytes
  // header check (RTF is plain text, not a ZIP), password rejection, Pages/HWP
  // unsupported, complex-table caveat, same-stem output name, and the CJK limit.
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('One .rtf file up to 10 MB');
  await expect(requirements).toContainText('10 MB (10 × 1,024 × 1,024 bytes)');
  await expect(requirements).toContainText('No separate page cap');
  await expect(requirements).toContainText('Password-protected documents are rejected');
  await expect(requirements).toContainText('Apple Pages');
  await expect(requirements).toContainText('HWP files are not supported');
  await expect(requirements).toContainText('Complex tables and embedded objects may render differently than in Word');
  await expect(requirements).toContainText('my.memo.pdf');
  await expect(page.locator('section[aria-labelledby="rtf-source"]')).toContainText(
    'Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
  );

  // Failure messages are quoted verbatim from the tool definition, inside the
  // closed <details> entries (read via textContent: closed details are not rendered).
  const failuresText = (await page.locator('section[aria-labelledby="if-it-fails"]').textContent())!;
  for (const message of [
    'This file could not be converted. Choose a valid, unlocked .rtf file.',
    'This document is password-protected. Remove the password before converting.',
    'The conversion engine failed to load. Check your connection and try again.',
    'Choose an RTF file to continue.',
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

test('rtf-to-pdf test fixture runs through the real controls: memo.rtf to memo.pdf, page count and text verified', async ({ page }) => {
  test.setTimeout(600_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/rtf-to-pdf/');

  await choose(page, 'memo.rtf', await readFile(exampleRtf), rtfMime);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');

  const run = runControl(page);
  await expect(run.first()).toContainText('Convert RTF to PDF');
  await run.first().click();

  const link = page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 240_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('memo.pdf');

  const pdfBytes = await readFile((await download.path())!);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  // Page count via pdf-lib; exact count is not pre-recorded for this engine run, so
  // assert a real PDF with at least one page and cross-check pdf.js agrees.
  const downloadedDoc = await PDFDocument.load(pdfBytes);
  const pageCount = downloadedDoc.getPageCount();
  expect(pageCount).toBeGreaterThanOrEqual(1);
  const pages = await readPdfPages(pdfBytes);
  expect(pages).toHaveLength(pageCount);
  // Text extraction pattern proven for this fixture by tests/unusual-conversions.spec.ts.
  expect(pages.join('\n')).toContain('Scribbleminds RTF Memo');
  expect(pages.join('\n')).toContain('40');
  expect(pages.join('\n')).toContain('50');
  expect(pages.join('\n')).toContain('Paper');
  expect(pages.join('\n')).toContain('Reyes');
  expect(apiTraffic).toEqual([]);
});

test('rtf-to-pdf refusal paths: wrong type, oversize and bad bytes named .rtf produce no download', async ({ page }) => {
  test.setTimeout(600_000);
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/rtf-to-pdf/');

  // Wrong type is refused at pick time, before any conversion can run.
  await choose(page, 'notes.txt', Buffer.from('plain text is not rich text'), 'text/plain');
  await expect(page.locator('[data-group-error]').filter({ hasText: 'is not a supported file type' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await page.goto('/pdf-tools/rtf-to-pdf/');
  await choose(page, 'big.rtf', Buffer.alloc(11 * 1024 * 1024, 0), rtfMime);
  await expect(page.locator('[data-group-error]').filter({ hasText: /exceeds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Bytes that do not start with {\rtf, named .rtf, fail the header check before the
  // engine loads, with the definition's invalid message verbatim in the alert region.
  await page.goto('/pdf-tools/rtf-to-pdf/');
  await choose(page, 'fake.rtf', Buffer.from('not rich text at all'), rtfMime);
  await runControl(page).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .rtf file.' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  expect(posts).toEqual([]);
});

test('rtf-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/rtf-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for rtf-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/rtf-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.rt-guide')).toHaveCount(0);
});
