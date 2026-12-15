import { expectPublicGuide } from './public-guide';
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
const CLIPPED = 'A very long project reference that keeps going …';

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

test('csv-to-pdf landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/csv-to-pdf/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/csv-to-pdf\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Convert CSV to PDF');

  for (const id of ['convert-steps', 'how-csv-is-read', 'table-layout', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .cv-guide: the workspace chrome and definition FAQs outside this
  // section are not part of this landing copy.)
  const guideText = (await page.locator('.cv-guide').textContent())!.toLowerCase();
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
  await expect(page.locator('.cv-guide a[href^="/examples/"], .cv-guide [href$=".csv"], .cv-guide [href$=".pdf"]')).toHaveCount(0);
  // Detail stays in closed <details>.
  await expect(page.locator('.cv-technical:not([open])')).toHaveCount(2);

  // Published input really is the probe input: quoted comma, escaped quotes,
  // empty last cell, 76-character note.
  const publishedCsv = await readFile(exampleCsv);
  expect(publishedCsv.length).toBe(INPUT_BYTES);
  const csv = publishedCsv.toString('utf-8');
  expect(csv).toBe(
    'name,team,note\n'
    + '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"\n'
    + 'Jonas,Oslo,\n'
    + 'Priya,Porto,A very long project reference that keeps going beyond forty eight characters\n',
  );
  expect(csv.split('\n')[3].split(',').at(-1)).toHaveLength(76);

  // Published output really is the probe download: one Letter page, equal
  // 180 pt columns (text at x = 40 / 220 / 400), clipped long cell.
  const publishedPdf = await readFile(examplePdf);
  expect(publishedPdf.length).toBe(OUTPUT_BYTES);
  expect(publishedPdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
  const publishedDoc = await PDFDocument.load(publishedPdf);
  expect(publishedDoc.getPageCount()).toBe(1);
  expect(publishedDoc.getPage(0).getSize()).toMatchObject({ width: 612, height: 792 });
  const publishedRead = await pdfjsRead(publishedPdf);
  expect(publishedRead.numPages).toBe(1);
  expect(publishedRead.pages[0].items.map((item) => item.str)).toEqual([
    'name', 'team', 'note',
    'Reyes, Amelia', 'Lisbon', 'Said "ready" on Friday',
    'Jonas', 'Oslo',
    'Priya', 'Porto', CLIPPED,
  ]);
  expect(publishedRead.pages[0].items[0].x).toBeCloseTo(40, 2);
  expect(publishedRead.pages[0].items[1].x).toBeCloseTo(220, 2);
  expect(publishedRead.pages[0].items[2].x).toBeCloseTo(400, 2);
  expect(publishedRead.pages[0].items[0].y).toBeCloseTo(744, 2);

  // Steps quote the real controls; requirements carry the verified caps.
  const steps = page.locator('.cv-steps');
  await expect(steps).toContainText('Choose CSV');
  await expect(steps).toContainText('Convert CSV to PDF');
  await expect(steps).toContainText('Download PDF');
  await expect(steps).toContainText('team.pdf');
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('256 KiB');
  await expect(requirements).toContainText('262,144 bytes');
  await expect(requirements).toContainText('200 non-empty rows');
  await expect(requirements).toContainText('12 columns');
  await expect(requirements).toContainText('my.notes.pdf');

  const reading = page.locator('section[aria-labelledby="how-csv-is-read"]');
  await expect(reading).toContainText('Comma only');
  await expect(reading).toContainText('name;city');
  await expect(reading).toContainText('widest row');

  const layout = page.locator('section[aria-labelledby="table-layout"]');
  await expect(layout).toContainText('612 × 792');
  await expect(layout).toContainText('540 pt');
  await expect(layout).toContainText('180 pt each');
  await expect(layout).toContainText('first 47 characters');
  await expect(layout).toContainText('45 rows fit on a page');
  await expect(layout).toContainText('not repeated');

  // Failures quote the processor messages (browser-definition.ts) verbatim,
  // plus the pick-time size and empty stops (browser-workflow.ts).
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a nonempty, valid UTF-8 document.');
  await expect(failures).toContainText('The document contains characters outside the supported Western European font.');
  await expect(failures).toContainText('This document would exceed 50 PDF pages. Split it into smaller files.');
  await expect(failures).toContainText('exceeds 256 KB. Choose a smaller file.');
  await expect(failures).toContainText('is empty. Choose a file that contains data.');
  await expect(page.locator('section[aria-labelledby="if-it-fails"] a[href="/pdf-tools/excel-to-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"] a[href="/pdf-tools/merge-pdf/"]')).toBeVisible();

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

test('csv-to-pdf test fixture runs through the real controls: quoted commas, clipped cell, fixed comma delimiter, refusals', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the real controls: %PDF, one Letter page, quoted
  // comma kept in one cell, escaped quotes collapsed, long cell clipped.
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
  expect(read.pages[0].items.map((item) => item.str)).toEqual([
    'name', 'team', 'note',
    'Reyes, Amelia', 'Lisbon', 'Said "ready" on Friday',
    'Jonas', 'Oslo',
    'Priya', 'Porto', CLIPPED,
  ]);
  expect(read.pages[0].items[0].x).toBeCloseTo(40, 2);
  expect(read.pages[0].items[1].x).toBeCloseTo(220, 2);
  expect(read.pages[0].items[2].x).toBeCloseTo(400, 2);
  // The clipped remainder is not in the PDF.
  expect(read.pages[0].text).not.toContain('beyond forty eight');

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

  // 13 columns in the widest row: refused as invalid, no download.
  await page.goto('/pdf-tools/csv-to-pdf/');
  const wide = `${Array.from({ length: 13 }, (_, i) => `c${i}`).join(',')}\nx,y\n`;
  await chooseCsv(page, 'wide.csv', Buffer.from(wide, 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose a nonempty, valid UTF-8 document.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Unsupported character: whole file refused, no download.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'emoji.csv', Buffer.from('name,note\nAna,ok 🚀\n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The document contains characters outside the supported Western European font.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Quoted line break: parses as one cell, then refused as unsupported character.
  await page.goto('/pdf-tools/csv-to-pdf/');
  await chooseCsv(page, 'break.csv', Buffer.from('"line1\nline2",x\ny,z\n', 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The document contains characters outside the supported Western European font.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // 201 non-empty rows: refused with the pages wording, no download.
  await page.goto('/pdf-tools/csv-to-pdf/');
  const many = ['h1,h2', ...Array.from({ length: 200 }, (_, i) => `r${i},v`)].join('\n') + '\n';
  await chooseCsv(page, 'many.csv', Buffer.from(many, 'utf-8'));
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('This document would exceed 50 PDF pages. Split it into smaller files.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Over 256 KiB: stopped when chosen, before conversion; no workspace run.
  await page.goto('/pdf-tools/csv-to-pdf/');
  const oversize = Buffer.from(`h\n${'a'.repeat(262144)}\n`, 'utf-8');
  expect(oversize.length).toBeGreaterThan(262144);
  await chooseCsv(page, 'oversize.csv', oversize);
  await expect(page.locator('[data-group-error]')).toContainText('exceeds 256 KB. Choose a smaller file.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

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
    expect(cells).toHaveLength(24);
    cells.forEach((cell, index) => {
      expect(cell.str).toMatch(/^W+(…|\.\.\.)$/);
      expect(cell.transform[4] + cell.width).toBeLessThanOrEqual(36 + (index % 12 + 1) * 45 - 3.9);
    });
  } finally {
    await task.destroy();
  }
});
