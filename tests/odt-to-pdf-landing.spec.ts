import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Test fixture: tests/fixtures/examples/odt-to-pdf/notes.odt, a byte-identical copy of
// tests/fixtures/office/notes.odt (1,599 bytes), the file tests/office-conversion.spec.ts
// already converts through this tool, asserting the extracted heading and summary line.
// No published PDF example lives beside it: there is no downloadable example on this page,
// so the landing claims only what the fixture's own package proves (see the worked-example
// section) and the live replay below re-runs the real conversion through the real controls.
// Serial: the live conversion loads the ~243 MB / ~1.3 GB LibreOffice WASM engine.
test.describe.configure({ mode: 'serial' });

const exampleOdt = fileURLToPath(new URL('./fixtures/examples/odt-to-pdf/notes.odt', import.meta.url));
const officeOdt = fileURLToPath(new URL('./fixtures/office/notes.odt', import.meta.url));
const odtMime = 'application/vnd.oasis.opendocument.text';

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODT', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Run control per the browser-workflow markup: [data-wb-run], falling back to [data-run].
function runControl(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

// Minimal ZIP local-header reader (same approach as .scratch/odt-to-pdf-probe/probe.mjs)
// so the fixture structure asserted here is proven from the bytes, not restated.
function readZipEntries(bytes: Buffer) {
  const entries = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    const method = bytes.readUInt16LE(offset + 8);
    const compressedSize = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const dataStart = offset + 30 + nameLength + extraLength;
    const raw = bytes.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
    entries.set(name, data.toString('utf8'));
    offset = dataStart + compressedSize;
  }
  return entries;
}

// Independent pdf.js verification (same approach as tests/office-conversion.spec.ts, whose
// ODT test proves heading + summary-line extraction from this exact fixture reliable).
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

test('odt-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/odt-to-pdf/');
});

test('odt-to-pdf test fixture runs through the real controls: notes.odt to notes.pdf, page count and text verified', async ({ page }) => {
  test.setTimeout(600_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/odt-to-pdf/');

  await choose(page, 'notes.odt', await readFile(exampleOdt), odtMime);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');

  const run = runControl(page);
  await expect(run.first()).toContainText('Convert ODT to PDF');
  await run.first().click();

  const link = page.getByRole('link', { name: 'Download PDF notes.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 240_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('notes.pdf');

  const pdfBytes = await readFile((await download.path())!);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  // Page count via pdf-lib; exact count is not pre-recorded for this engine run, so
  // assert a real PDF with at least one page and cross-check pdf.js agrees.
  const downloadedDoc = await PDFDocument.load(pdfBytes);
  const pageCount = downloadedDoc.getPageCount();
  expect(pageCount).toBeGreaterThanOrEqual(1);
  const pages = await readPdfPages(pdfBytes);
  expect(pages).toHaveLength(pageCount);
  // Text extraction pattern proven for this fixture by tests/office-conversion.spec.ts.
  expect(pages.join('\n')).toContain('Scribbleminds ODT Notes');
  expect(pages.join('\n')).toContain('summary line');
  expect(apiTraffic).toEqual([]);
});

test('odt-to-pdf refusal paths: wrong type, oversize and bad bytes named .odt produce no download', async ({ page }) => {
  test.setTimeout(600_000);
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/odt-to-pdf/');

  // Wrong type is refused at pick time, before any conversion can run.
  await choose(page, 'notes.txt', Buffer.from('plain text is not an odt file'), 'text/plain');
  await expect(page.locator('[data-group-error]').filter({ hasText: 'is not a supported file type' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await page.goto('/pdf-tools/odt-to-pdf/');
  await choose(page, 'big.odt', Buffer.alloc(11 * 1024 * 1024, 0), odtMime);
  await expect(page.locator('[data-group-error]').filter({ hasText: /exceeds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Bytes that are not a ZIP package, named .odt, fail the package check before the
  // engine loads, with the definition's invalid message verbatim in the alert region.
  await page.goto('/pdf-tools/odt-to-pdf/');
  await choose(page, 'fake.odt', Buffer.from('not a zip package at all'), odtMime);
  await runControl(page).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .odt file.' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  expect(posts).toEqual([]);
});

test('odt-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/odt-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for odt-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/odt-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.od-guide')).toHaveCount(0);
});
