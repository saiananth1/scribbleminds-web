import { expectCompactLanding, expectPublicGuide } from './public-guide';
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
const EXPECTED_META = 'Extracted 20 words from 3 pages.';

/** Same calls and joining as the processor: getTextContent per page, items
 * joined without extra spaces except at line endings, whitespace collapsed. */
async function extractPages(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : ''))
        .join('')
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

test('pdf-to-text landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-to-text/');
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
  await expect(page.locator('.wb-pdf-result .editor-secondary-row')).toBeHidden();
  const downloaded = await runAndDownloadText(page, 'notes.txt');
  expect(downloaded).toBe(EXPECTED_FULL);

  // Zero-page PDF: succeeds with the published 0/0 result line and an
  // empty .txt download.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles({ name: 'zero.pdf', mimeType: 'application/pdf', buffer: zeroPagePdf() });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Extracted 0 words from 0 pages.', { timeout: 60_000 });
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

  // Encrypted PDF: no password field exists, so the tool explains the lock.
  await page.goto('/pdf-tools/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles(protectedPdf);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('This PDF is password-protected. Unlock it first, then try again.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // App route starts on the clean picker screen until a PDF is chosen.
  await page.goto('/app/pdf-to-text/');
  await expect(page.locator('.wb-shell')).toHaveAttribute('data-wb-stage', 'app-empty');
  await expect(page.locator('[data-wb-run]')).toBeHidden();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('pdf-to-text landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-to-text/');
    await expectPublicGuide(page);
    await expect(page.locator('#instructions-title')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-to-text stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-to-text/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pt-guide')).toHaveCount(0);
});
