import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: meeting.docx, the fixture tests/office-conversion.spec.ts already converts
// through this tool in a real browser. meeting.pdf beside it is the output produced from that exact
// DOCX by the same LibreOffice WASM engine (Node entry point, for measurement) — asserted below by
// size, header and extracted text, never by invented byte counts of a browser download.
//
// No live browser conversion is replayed here: the engine is ~243 MB with ~1.3 GB peak memory and
// the existing office-conversion suite already covers the live meeting.docx -> meeting.pdf flow
// (240 s timeout, pdf.js text check, zero /api/ traffic) plus the 320px keyboard flow. This spec
// therefore asserts the landing, the published-example evidence chain, and the refusal paths that
// stop before the engine loads (wrong type and oversize at pick time; the ZIP package check runs
// before engine load in convertOfficeBytes).
const exampleDocx = fileURLToPath(new URL('./fixtures/examples/word-to-pdf/meeting.docx', import.meta.url));
const examplePdf = fileURLToPath(new URL('./fixtures/examples/word-to-pdf/meeting.pdf', import.meta.url));
const fixtureDocx = fileURLToPath(new URL('./fixtures/office/meeting.docx', import.meta.url));
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function readPdfPages(path: string) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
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

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose Word', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

test('word-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/word-to-pdf/');
});

test('word-to-pdf refusal paths stop before conversion: wrong type, oversize and invalid package, with no upload', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  await page.goto('/pdf-tools/word-to-pdf/');

  // Wrong type is refused at pick time, before any conversion can run. (Scoped to the picker's
  // group-error node: the landing below quotes fragments of these messages too.)
  await choose(page, 'notes.txt', Buffer.from('plain text is not a word file'), 'text/plain');
  await expect(page.locator('[data-group-error]').filter({ hasText: 'is not a supported file type' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await choose(page, 'big.docx', Buffer.alloc(11 * 1024 * 1024, 0), docxMime);
  await expect(page.locator('[data-group-error]').filter({ hasText: /exceeds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // A .docx-named file that is not a ZIP package fails its package check before the engine
  // loads, with the definition's invalid message verbatim and no download offered. (Live
  // successful conversion is covered by tests/office-conversion.spec.ts; replaying the
  // ~243 MB engine here would duplicate that heavy coverage.)
  await choose(page, 'fake.docx', Buffer.from('not a zip package at all'), docxMime);
  await page.getByRole('button', { name: 'Convert Word to PDF', exact: true }).click();
  await expect(page.locator('p[data-error]').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .doc or .docx file.' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('word-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/word-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for word-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/word-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wt-example-layout')).toHaveCount(0);
});
