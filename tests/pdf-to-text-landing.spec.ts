import { expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Probe fixtures (see .scratch/pdf-to-text-probe/probe.mjs, mirroring
// extractPdfTextPages + the pdf-to-text branch in
// src/tools/suite/pdf-workbench-suite.ts): notes.pdf is a generated 3-page
// PDF (1,422 bytes) — page 1 two stacked lines plus adjacent "Hel"/"lo frag"
// fragments, page 2 two columns drawn interleaved (L1,R1,L2,R2), page 3 a
// filled rectangle with no text. Extraction yields 20 words in 3 pages;
// the blank page contributes only its header. protected.pdf beside it is a
// copy of tests/fixtures/protected.pdf (828 bytes): PDF.js without a
// password rejects it as PasswordException "No password given".
// Node omits the browser-only worker/CMap URLs; for these standard-font
// fixtures getTextContent returns the same items as the browser run.
const examplePdf = fileURLToPath(new URL('./fixtures/examples/pdf-to-text/notes.pdf', import.meta.url));
const protectedPdf = fileURLToPath(new URL('./fixtures/examples/pdf-to-text/protected.pdf', import.meta.url));
const EXPECTED_PAGES = [
  'Alpha first line Alpha second line Hello frag',
  'Left column one Right column one Left column two Right column two',
  '',
];
const EXPECTED_FULL = '--- Page 1 ---\nAlpha first line Alpha second line Hello frag\n\n'
  + '--- Page 2 ---\nLeft column one Right column one Left column two Right column two\n\n'
  + '--- Page 3 ---\n';
const EXPECTED_META = 'Extracted 20 words from 3 page(s).';

/** Same calls and joining as the processor: getTextContent per page, items
 * mapped to str ('' when absent), joined with ' ', whitespace collapsed. */
async function extractPages(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim());
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

function fullText(pages: string[]) {
  return pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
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
// [data-wb-run] ("Extract Text"), not BrowserWorkflow's [data-run]. Its
// liveRun is false: choosing a file only stages the workspace, so the run
// button must be clicked explicitly.
async function runAndDownloadText(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return (await readFile((await download.path())!)).toString('utf-8');
}

test('pdf-to-text landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-to-text/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-to-text\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Extract Text from PDF');

  for (const id of ['extract-steps', 'how-text-is-joined', 'scanned-pages', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No trust phrases and no downloadable examples in the guide itself; both
  // detail blocks stay closed. (Scoped to .pt-guide: workspace chrome and
  // definition FAQs outside this section are not part of this landing copy.)
  const guideText = (await page.locator('.pt-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'not uploaded',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.pt-guide a[href^="/examples/"], .pt-guide [download], .pt-guide a[href$=".pdf"], .pt-guide a[href$=".txt"]')).toHaveCount(0);
  await expect(page.locator('.pt-technical:not([open])')).toHaveCount(2);

  // Published fixture really is the probe input and extracts to the verbatim
  // worked example: flattened lines, interleaved columns, blank page 3.
  const fixtureBytes = await readFile(examplePdf);
  expect(fixtureBytes.length).toBe(1422);
  expect(fixtureBytes.subarray(0, 4).toString('ascii')).toBe('%PDF');
  const pages = await extractPages(fixtureBytes);
  expect(pages).toEqual(EXPECTED_PAGES);
  expect(fullText(pages)).toBe(EXPECTED_FULL);
  const words = pages.join(' ').trim().split(/\s+/).filter(Boolean).length;
  expect(words).toBe(20);

  // The encrypted fixture copy rejects without a password, as in the browser.
  const protectedBytes = await readFile(protectedPdf);
  expect(protectedBytes.length).toBe(828);
  await expect(extractPages(protectedBytes)).rejects.toMatchObject({ name: 'PasswordException', message: 'No password given' });

  // Worked example and steps quote the real controls and result line.
  const stepsSection = page.locator('section[aria-labelledby="extract-steps"]');
  await expect(stepsSection).toContainText('1,422 bytes');
  await expect(stepsSection).toContainText(EXPECTED_META);
  await expect(stepsSection).toContainText('Alpha first line Alpha second line Hello frag');
  await expect(stepsSection).toContainText('Left column one Right column one Left column two Right column two');
  await expect(stepsSection).toContainText('--- Page 3 ---');
  const steps = page.locator('.pt-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('does not extract anything yet');
  await expect(steps).toContainText('Extract Text');
  await expect(steps).toContainText('notes.txt');

  // Joining rules: one line per page, item order with interleaved columns.
  const joined = page.locator('section[aria-labelledby="how-text-is-joined"]');
  await expect(joined).toContainText('One line per page');
  await expect(joined).toContainText('Item order, not reading order');
  await expect(joined).toContainText('does not sort items by');
  await expect(joined).toContainText('Extracted 0 words from 0 page(s).');

  // Scanned-page honesty, with the OCR route offered.
  const scanned = page.locator('section[aria-labelledby="scanned-pages"]');
  await expect(scanned).toContainText('no OCR');
  await expect(scanned).toContainText('only page headers and the result line reports 0 words');
  await expect(scanned.locator('a[href="/pdf-tools/pdf-ocr/"]')).toBeVisible();

  // Requirements carry the verified naming rule.
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('my.notes.PDF');
  await expect(requirements).toContainText('my.notes.txt');
  await expect(requirements).toContainText('no byte-size or page-count limit');

  // Failures quote the processor / PDF.js messages verbatim.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Invalid PDF structure.');
  await expect(failures).toContainText('The PDF file is empty, i.e. its size is zero bytes.');
  await expect(failures).toContainText('No password given');
  await expect(failures).toContainText('Choose an unlocked PDF file first.');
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

test('test fixture runs through the real controls: exact text download, refusals for bad, empty and encrypted bytes', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the real controls: preview and download carry the
  // exact probed text, interleaved columns and header-only blank page.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles(examplePdf);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText(EXPECTED_META, { timeout: 60_000 });
  await expect(page.locator('[data-wb-run]')).toBeEnabled();
  expect(await page.locator('[data-wb-output] .wb-pre').textContent()).toBe(EXPECTED_FULL);
  const downloaded = await runAndDownloadText(page, 'notes.txt');
  expect(downloaded).toBe(EXPECTED_FULL);

  // Zero-page PDF: succeeds with the published 0/0 result line and an
  // empty .txt download.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles({ name: 'zero.pdf', mimeType: 'application/pdf', buffer: zeroPagePdf() });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Extracted 0 words from 0 page(s).', { timeout: 60_000 });
  expect(await runAndDownloadText(page, 'zero.txt')).toBe('');

  // Non-PDF bytes named .pdf: refused with the PDF.js message, no download.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Invalid PDF structure.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // Zero-byte file: refused with the PDF.js empty message, no download.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles({ name: 'empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('The PDF file is empty, i.e. its size is zero bytes.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // Encrypted PDF: no password field exists, so PDF.js refuses it verbatim.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles(protectedPdf);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('No password given');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // Running in the app workspace before choosing a file hits the guard.
  await page.goto('/app/pdf-to-text/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an unlocked PDF file first.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('pdf-to-text landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-to-text/');
    await expectPublicGuide(page);
    await expect(page.locator('#extract-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-to-text stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-to-text/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pt-guide')).toHaveCount(0);
});
