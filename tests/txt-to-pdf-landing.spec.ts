import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: probe-generated (.scratch/txt-to-pdf-probe/probe.mjs, pdf-lib
// mirroring src/tools/documents/text-pdf.ts). meeting-notes.txt is 1,790 bytes:
// Café title, one 200-character line, a blank line, a tab-indented line, then
// Note 1..Note 50. meeting-notes.pdf is the probe download: 2,453 bytes, 2 pages
// of 612 x 792 pt, page 1 ending at Note 43 and page 2 carrying Note 44..50.
const exampleTxt = fileURLToPath(new URL('./fixtures/examples/txt-to-pdf/meeting-notes.txt', import.meta.url));
const examplePdf = fileURLToPath(new URL('./fixtures/examples/txt-to-pdf/meeting-notes.pdf', import.meta.url));
const INPUT_BYTES = 1790;
const OUTPUT_BYTES = 2453;
const WRAP_RUN_1 = 'The committee agreed to repair the north harbour steps before the winter tides arrive, and to put a short';
const WRAP_RUN_2 = 'notice on the lower path so visitors who use it every day know where the work will take place.';

interface PdfItem { str: string; x: number; y: number }

async function pdfjsRead(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
      const page = await doc.getPage(i + 1);
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => {
        if (!('str' in item)) return [];
        const textItem = item as unknown as { str: string; transform: number[] };
        return [{ str: textItem.str, x: textItem.transform[4], y: textItem.transform[5] }];
      }) as PdfItem[];
      const viewport = page.getViewport({ scale: 1 });
      return { width: viewport.width, height: viewport.height, items, text: items.map((item) => item.str).join(' ') };
    }));
    return { numPages: doc.numPages, pages };
  } finally {
    await task.destroy();
  }
}

async function chooseTxt(page: Page, name: string, buffer: Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'text/plain', buffer });
}

async function convertAndDownload(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  const link = page.getByRole('link', { name: `Download PDF ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('txt-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/txt-to-pdf/');
});

test('txt-to-pdf test fixture runs through the real controls, with refusal for unsupported characters, whitespace-only and over-50-page files', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example: two Letter pages, wrapped runs, tab indent, Note 43 | Note 44 boundary.
  await page.goto('/pdf-tools/txt-to-pdf/');
  await chooseTxt(page, 'meeting-notes.txt', await readFile(exampleTxt));
  const downloaded = await convertAndDownload(page, 'meeting-notes.pdf');
  expect(downloaded.length).toBeGreaterThan(0);
  const downloadedDoc = await PDFDocument.load(downloaded);
  expect(downloadedDoc.getPageCount()).toBe(2);
  expect(downloadedDoc.getPage(0).getSize()).toMatchObject({ width: 612, height: 792 });
  const read = await pdfjsRead(downloaded);
  expect(read.numPages).toBe(2);
  expect(read.pages.map((p) => [p.width, p.height])).toEqual([[612, 792], [612, 792]]);
  expect(read.pages[0].items).toHaveLength(47);
  expect(read.pages[0].text).toContain('Café meeting notes - harbour steps');
  expect(read.pages[0].items[1].str).toBe(WRAP_RUN_1);
  expect(read.pages[0].items[2].str).toBe(WRAP_RUN_2);
  expect(read.pages[0].items[3].str).toBe('Action: Maya to photograph the steps at low tide on Friday.');
  expect(read.pages[0].items[3].x).toBeCloseTo(48.232, 2);
  expect(read.pages[0].items.at(-1)?.str).toBe('Note 43: check the tide board');
  expect(read.pages[1].items.map((item) => item.str)).toEqual(
    Array.from({ length: 7 }, (_, i) => `Note ${44 + i}: check the tide board`),
  );
  expect(read.pages[1].text).not.toContain('Note 43');

  // Unsupported character: whole file refused with the published message, no download.
  await page.goto('/pdf-tools/txt-to-pdf/');
  await chooseTxt(page, 'bad.txt', Buffer.from('Emoji 😀 test\n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await expect(page.getByText('The document contains characters outside the supported Western European font.', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Whitespace-only: refused as invalid, no download.
  await page.goto('/pdf-tools/txt-to-pdf/');
  await chooseTxt(page, 'blank.txt', Buffer.from('  \n\t\n ', 'utf-8'));
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await expect(page.getByText('Choose a nonempty, valid UTF-8 document.', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // 2,401 short lines: over the 50-page cap (48 wrapped lines per page), no download.
  await page.goto('/pdf-tools/txt-to-pdf/');
  const tooLong = Array.from({ length: 2401 }, (_, i) => `Line ${i + 1}`).join('\n');
  await chooseTxt(page, 'too-long.txt', Buffer.from(tooLong, 'utf-8'));
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await expect(page.getByText('This document would exceed 50 PDF pages. Split it into smaller files.', { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('txt-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/txt-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('txt-to-pdf converts multilingual Unicode text and currency symbols to searchable PDF text', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/app/txt-to-pdf/');
  const tokens = ['₹1,250', '₺420', '₴900', '₽500', '฿300', 'Adıyaman', 'Bình Định', 'Привет', 'Москва'];
  const content = `Invoice total: ${tokens.join(' · ')}\n`;
  await chooseTxt(page, 'multilingual.txt', Buffer.from(content, 'utf-8'));
  const downloaded = await convertAndDownload(page, 'multilingual.pdf');
  const read = await pdfjsRead(downloaded);
  expect(read.numPages).toBe(1);
  const compact = read.pages[0].text.replace(/\s+/g, '');
  for (const token of tokens) {
    expect(compact).toContain(token.replace(/\s+/g, ''));
  }
  expect(compact).not.toMatch(/[\u0000-\u001f\ufffd]/);
});

test('app workspace for txt-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/txt-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tp-table')).toHaveCount(0);
});
