import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: tests/fixtures/office/budget.xlsx, copied to
// public/examples/excel-to-pdf/budget.xlsx. budget.pdf beside it is the same
// engine's conversion of that workbook (LibreOffice WASM, verified in Node):
// 2 pages — Budget print area A1:C4 with formula results 40/50, then Notes.
// The live replay below mirrors tests/office-suite.spec.ts (same fixture, text
// and page assertions); PDF bytes embed timestamps, so no byte equality is claimed.
const exampleXlsx = fileURLToPath(new URL('../public/examples/excel-to-pdf/budget.xlsx', import.meta.url));
const examplePdf = fileURLToPath(new URL('../public/examples/excel-to-pdf/budget.pdf', import.meta.url));

// Serial: the live conversion loads the ~243 MB / ~1.3 GB engine (see office-suite).
test.describe.configure({ mode: 'serial' });

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose Excel', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Independent pdf.js verification (same helper approach as office-suite).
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

test('excel-to-pdf landing shows the worked example, requirements and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/excel-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/excel-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert Excel to PDF', level: 1 })).toBeVisible();

  for (const id of ['worked-example', 'convert-steps', 'file-requirements', 'page-setup', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: sheet table, output pages, both downloadable assets.
  const table = page.locator('.ex-table');
  await expect(table).toContainText('Scribbleminds Budget Review');
  await expect(table).toContainText('Paper');
  await expect(table).toContainText('40');
  await expect(table).toContainText('50');
  await expect(page.locator('.ex-output')).toContainText('budget.pdf');
  await expect(page.locator('.ex-output')).toContainText('Page 2');
  await expect(page.locator('a[href="/examples/excel-to-pdf/budget.xlsx"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/excel-to-pdf/budget.pdf"]')).toBeVisible();

  // The published files really are the verified workbook and its conversion.
  const publishedXlsx = await readFile(exampleXlsx);
  expect(publishedXlsx.length).toBe(5498);
  expect(publishedXlsx.subarray(0, 4).toString('hex')).toBe('504b0304'); // ZIP/OOXML magic
  const publishedPdf = await readFile(examplePdf);
  expect(publishedPdf.length).toBe(10775);
  expect(publishedPdf.subarray(0, 5).toString()).toBe('%PDF-');
  const publishedPages = await readPdfPages(publishedPdf);
  expect(publishedPages).toHaveLength(2);
  expect(publishedPages[0]).toContain('Scribbleminds Budget Review');
  expect(publishedPages[0]).toContain('40');
  expect(publishedPages[0]).toContain('50');
  expect(publishedPages[1]).toContain('Second sheet carryover line');

  // Steps quote the real controls; requirements carry caps and sheet behavior.
  const steps = page.locator('.ex-steps');
  await expect(steps).toContainText('Choose Excel');
  await expect(steps).toContainText('Convert Excel to PDF');
  await expect(steps).toContainText('budget.pdf');
  await expect(steps).toContainText('243 MB');
  const requirements = page.locator('.ex-rows').first();
  await expect(requirements).toContainText('10 MB');
  await expect(requirements).toContainText('print area');
  await expect(requirements).toContainText('Hidden sheets are left out');
  await expect(requirements).toContainText('calculated values');
  await expect(page.locator('section[aria-labelledby="page-setup"]')).toContainText('Scale to Fit');
  await expect(page.locator('section[aria-labelledby="page-setup"] a[href="/pdf-tools/compress-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('could not be converted. Choose a valid, unlocked .xlsx file.');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('password-protected. Remove the password in Excel');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('excel-to-pdf worked example replays through the real controls: both sheets, evaluated formulas, no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/excel-to-pdf/');
  await page.locator('input[type=file]').setInputFiles(exampleXlsx);
  await expect(page.getByText('This tool processes files on your device.')).toBeVisible();
  await page.getByRole('button', { name: 'Convert Excel to PDF', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('budget.pdf');
  const pages = await readPdfPages(await readFile((await download.path())!));
  const text = pages.join('\n');
  expect(text).toContain('Scribbleminds Budget Review');
  expect(text).toContain('40'); // B3*10 evaluated by the engine
  expect(text).toContain('50'); // B4*25 evaluated by the engine
  expect(text).toContain('Second sheet carryover line');
  // Print area A1:C4 keeps sheet 1 on one page; sheet 2 is page 2.
  expect(pages).toHaveLength(2);
  expect(apiTraffic).toEqual([]);
});

test('excel-to-pdf refusal paths: wrong type, oversize and unreadable workbook produce no download', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/excel-to-pdf/');

  await choose(page, 'notes.txt', Buffer.from('plain text is not a spreadsheet'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await page.goto('/pdf-tools/excel-to-pdf/');
  await choose(
    page,
    'big.xlsx',
    Buffer.alloc(11 * 1024 * 1024, 0),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  await expect(page.getByText(/exceeds/i)).toBeVisible();

  // A non-workbook named .xlsx is refused by the processor with its verbatim message.
  await page.goto('/pdf-tools/excel-to-pdf/');
  await choose(
    page,
    'fake.xlsx',
    Buffer.from('not a zip workbook at all'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  await page.getByRole('button', { name: 'Convert Excel to PDF', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .xlsx file.' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();
  expect(posts).toEqual([]);
});

test('excel-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/excel-to-pdf/');
    await expect(page.locator('.ex-table')).toBeVisible();
    await expect(page.locator('.ex-output')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for excel-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/excel-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ex-table')).toHaveCount(0);
});
