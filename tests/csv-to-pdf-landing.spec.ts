import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: probe-generated (.scratch/csv-to-pdf-probe/probe.mjs, pdf-lib
// mirroring src/tools/documents/csv-pdf.ts). team.csv is 166 bytes: header plus
// a quoted-comma row with escaped quotes, a row with an empty last cell, and a
// 76-character note. team.pdf is the probe download: 1,339 bytes, one
// 612 x 792 pt page, the long note clipped to 47 characters plus an ellipsis.
const exampleCsv = fileURLToPath(new URL('./fixtures/examples/csv-to-pdf/team.csv', import.meta.url));
const examplePdf = fileURLToPath(new URL('./fixtures/examples/csv-to-pdf/team.pdf', import.meta.url));
const INPUT_BYTES = 166;
const OUTPUT_BYTES = 1339;
const NOTE = 'A very long project reference that keeps going beyond forty eight characters';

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
        // This environment's pdfjs inserts pure-space/empty runs between cells;
        // trimmed cells are never blank, so drop them before comparing.
        if (textItem.str.trim() === '') return [];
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

async function chooseCsv(page: Page, name: string, buffer: Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'text/csv', buffer });
}

async function convertAndDownload(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  const link = page.getByRole('link', { name: `Download PDF ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('csv-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/csv-to-pdf/');
});

test('csv-to-pdf test fixture runs through the real controls: quoted commas, wrapped cell, fixed comma delimiter, refusals', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the real controls: %PDF, one Letter page, quoted
  // comma kept in one cell, escaped quotes collapsed, long cell wrapped.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'team.csv', await readFile(exampleCsv));
  const downloaded = await convertAndDownload(page, 'team.pdf');
  expect(downloaded.subarray(0, 4).toString('ascii')).toBe('%PDF');
  expect(downloaded.length).toBeGreaterThan(0);
  const downloadedDoc = await PDFDocument.load(downloaded);
  expect(downloadedDoc.getPageCount()).toBe(1);
  expect(downloadedDoc.getPage(0).getSize()).toMatchObject({ width: 612, height: 792 });
  const read = await pdfjsRead(downloaded);
  expect(read.numPages).toBe(1);
  expect(read.pages[0].items.slice(0, 10).map((item) => item.str)).toEqual([
    'name', 'team', 'note',
    'Reyes, Amelia', 'Lisbon', 'Said "ready" on Friday',
    'Jonas', 'Oslo',
    'Priya', 'Porto',
  ]);
  expect(read.pages[0].items[0].x).toBeCloseTo(40, 2);
  expect(read.pages[0].items[1].x).toBeCloseTo(220, 2);
  expect(read.pages[0].items[2].x).toBeCloseTo(400, 2);
  expect(read.pages[0].items.slice(10).map(item => item.str).join('').replace(/\s/g, '')).toBe(NOTE.replace(/\s/g, ''));

  // Semicolon file: fixed comma only, so each line is a single cell.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'semi.csv', Buffer.from('name;city\nAna;Porto\n', 'utf-8'));
  const semi = await convertAndDownload(page, 'semi.pdf');
  const semiRead = await pdfjsRead(semi);
  expect(semiRead.pages[0].items.map((item) => item.str)).toEqual(['name;city', 'Ana;Porto']);

  // Ragged rows: widest row sets 3 columns, short row padded with empty cell.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'ragged.csv', Buffer.from('a,b,c\nx,y\n', 'utf-8'));
  const ragged = await convertAndDownload(page, 'ragged.pdf');
  const raggedRead = await pdfjsRead(ragged);
  expect(raggedRead.pages[0].items.map((item) => item.str)).toEqual(['a', 'b', 'c', 'x', 'y']);
  expect(raggedRead.pages[0].items[0].x).toBeCloseTo(40, 2);
  expect(raggedRead.pages[0].items[1].x).toBeCloseTo(220, 2);

  // Whitespace-only: refused as invalid, no download.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'blank.csv', Buffer.from('  \n  \n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose a nonempty, valid UTF-8 document.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Columns beyond the first printable section continue on a new page.
  await page.goto('/pdf-tools/csv-to-pdf/');
  const wide = Array.from({ length: 13 }, (_, i) => 'c' + i).join(',');
  await chooseCsv(page, 'wide.csv', Buffer.from(wide));
  const sections = await pdfjsRead(await convertAndDownload(page, 'wide.pdf'));
  expect(sections.pages[0].text).toContain('c11');
  expect(sections.pages[1].text).toBe('c12');

  // Unsupported character: whole file refused, no download.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'emoji.csv', Buffer.from('name,note\nAna,ok 🚀\n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('A cell contains an unsupported character or line break. Check for emoji and multiline values.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Quoted line break: parses as one cell, then refused as unsupported character.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'break.csv', Buffer.from('"line1\nline2",x\ny,z\n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('A cell contains an unsupported character or line break. Check for emoji and multiline values.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // One upload crosses the previous byte, row, cell and page caps.
  await page.goto('/app/csv-to-pdf/');
  const many = Array.from({ length: 2500 }, (_, i) => 'row' + i + ',' + 'a'.repeat(108)).join('\n');
  expect(Buffer.byteLength(many)).toBeGreaterThan(262144);
  await chooseCsv(page, 'many.csv', Buffer.from(many));
  const large = await pdfjsRead(await convertAndDownload(page, 'many.pdf'));
  expect(large.numPages).toBeGreaterThan(50);
  expect(large.pages.flatMap(p => p.items).filter(item => item.str.startsWith('row'))).toHaveLength(2500);
  expect(large.pages.at(-1)?.text).toContain('row2499');

  expect(uploads).toEqual([]);
});

test('csv-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/csv-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cv-guide')).toHaveCount(0);
});

test('wide CSV header and body values stay inside all twelve columns', async ({ page }) => {
  await page.goto('/app/csv-to-pdf/');
  const row = Array(12).fill('W'.repeat(48)).join(',');
  await chooseCsv(page, 'wide.csv', Buffer.from(row + '\n' + row));
  const bytes = await convertAndDownload(page, 'wide.pdf');
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const sheet = await (await task.promise).getPage(1);
    const content = await sheet.getTextContent();
    const cells = content.items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
    expect(cells.map(cell => cell.str).join('')).toBe('W'.repeat(24 * 48));
    cells.forEach((cell, index) => {
      expect(cell.str).toMatch(/^W+$/);
      expect(cell.transform[4] + cell.width).toBeLessThanOrEqual(36 + (index % 12 + 1) * 45 - 3.9);
    });
  } finally {
    await task.destroy();
  }
});

test('currency symbols and multilingual names survive CSV conversion as searchable text', async ({ page }) => {
  await page.goto('/app/csv-to-pdf/');
  const symbols = ['₹', '₾', '؋', '฿', '৳', '៛', 'රු', 'ރ', '﷼', '₴', '₩', '₵', '₺', '₽', 'تومان', 'лв', 'Kč', 'đồng', 'ʻ', 'Adıyaman', 'Çankırı', 'Bà Rịa-Vũng Tàu', 'Bình Định'];
  const csv = ['ID,Symbol', ...symbols.map((symbol, i) => [i, symbol].join(','))].join('\n');
  await chooseCsv(page, 'currency.csv', Buffer.from(csv));
  const result = await pdfjsRead(await convertAndDownload(page, 'currency.pdf'));
  const text = result.pages[0].text.replace(/\s/g, '');
  for (const symbol of symbols) expect(text).toContain(symbol.replace(/\s/g, ''));
  expect(text).not.toMatch(/[\u0000-\u001f\ufffd]/);
});

test('CSV preview shows only the first 50 rows and exports the full table', async ({ page }) => {
  await page.goto('/app/csv-to-pdf/');
  const rows = ['Code,Symbol,Name', 'INR,₹,"Rupee, Indian"', '', ...Array.from({ length: 60 }, (_, i) => 'code' + i + ',€,Euro')];
  await chooseCsv(page, 'sample.csv', Buffer.from(rows.join('\r\n')));
  const preview = page.locator('.csv-preview');
  await expect(preview.locator('tr')).toHaveCount(50);
  await expect(preview.locator('caption')).toHaveText('First 50 rows');
  const captionBelowTable = await preview.evaluate((table) => {
    const caption = table.querySelector('caption')!.getBoundingClientRect();
    const lastRow = table.querySelector('tbody tr:last-child')!.getBoundingClientRect();
    return caption.top >= lastRow.bottom - 1;
  });
  expect(captionBelowTable).toBe(true);
  await expect(preview.locator('th')).toHaveText(['Code', 'Symbol', 'Name']);
  await expect(preview.locator('tbody tr').first().locator('td')).toHaveText(['INR', '₹', 'Rupee, Indian']);
  await expect(preview.locator('tr').last()).toContainText('code47');
  await expect(preview).not.toContainText('code48');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(preview).toHaveCSS('font-size', '17.5px');
  await page.locator('[data-zoom-fit]').click();
  await expect(preview).toHaveCSS('font-size', '14px');
  const result = await pdfjsRead(await convertAndDownload(page, 'sample.pdf'));
  expect(result.pages.at(-1)?.text).toContain('code59');
});
