import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published examples: notes.txt -> notes.pdf and ledger.csv -> ledger.pdf, produced by the hub's own
// text/CSV processors (pdf-lib) from the published sources. Sizes and page geometry below are the
// published files' exact values; the TXT replay asserts the same pages/text through the live tool
// (not byte-for-byte, since PDF timestamps differ between runs).
const exampleTxt = fileURLToPath(new URL('../public/examples/pdf-converter/notes.txt', import.meta.url));
const exampleTxtPdf = fileURLToPath(new URL('../public/examples/pdf-converter/notes.pdf', import.meta.url));
const exampleCsv = fileURLToPath(new URL('../public/examples/pdf-converter/ledger.csv', import.meta.url));
const exampleCsvPdf = fileURLToPath(new URL('../public/examples/pdf-converter/ledger.pdf', import.meta.url));

const txtText =
  'PDF Converter check\nThis note travelled from TXT to PDF.\nThe words stay selectable; the page is US Letter.';
const csvText =
  'Item,Quantity,Price,Status\nNotebooks,12,4.50,Packed\nPens,40,1.25,Packed\nFolders,8,2.75,Waiting';

async function pdfPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    const sizes: Array<[number, number]> = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      sizes.push([viewport.width, viewport.height]);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    return { pages, sizes };
  } finally {
    await task.destroy();
  }
}

function trackUploads(page: Page) {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  return uploads;
}

// Mirrors the converter flow covered by tests/ui-smallpdf-layout.spec.ts:
// filechooser via "Choose file", then the real "Convert file" button.
async function choose(page: Page, name: string, mimeType: string, buffer: Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}

async function downloadConverted(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download converted file ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('pdf-converter landing shows the routing table, worked example, unavailable paths and limits, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads = trackUploads(page);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-converter/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-converter\/$/);
  await expect(page.getByRole('heading', { name: 'PDF Converter', level: 1 })).toBeVisible();

  // Section shell: jump nav, focusable headings, back-to-tool link.
  for (const id of ['route-by-type', 'worked-example', 'page-choices', 'not-in-this-hub', 'limits-errors', 'convert-steps']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Routing table: every accepted input kind and its real output, plus the refused remainder.
  const routing = page.locator('.pc-table');
  await expect(routing).toContainText('PDF');
  await expect(routing).toContainText('name-page-1.jpg');
  await expect(routing).toContainText('TXT');
  await expect(routing).toContainText('CSV');
  await expect(routing).toContainText('HTML');
  await expect(routing).toContainText('612 × 792 pt');
  await expect(routing).toContainText('BMP, WebP, AVIF, GIF, TIFF, HEIC/HEIF, SVG, PSD, CR2, DNG');
  await expect(page.locator('section[aria-labelledby="route-by-type"]')).toContainText('document.pdf');

  // Worked example: exact sources, published outputs, download links.
  const example = page.locator('.pc-example-grid');
  await expect(example).toContainText('notes.txt');
  await expect(example).toContainText('This note travelled from TXT to PDF.');
  await expect(example).toContainText('notes.pdf');
  await expect(example).toContainText('1,006 bytes');
  await expect(example).toContainText('ledger.csv');
  await expect(example).toContainText('Notebooks,12,4.50,Packed');
  await expect(example).toContainText('ledger.pdf');
  await expect(example).toContainText('1,401 bytes');
  for (const asset of ['notes.txt', 'notes.pdf', 'ledger.csv', 'ledger.pdf']) {
    await expect(page.locator(`a[href="/examples/pdf-converter/${asset}"]`)).toBeVisible();
  }

  // The published files really are the sources and the PDFs the processors produce from them.
  expect(await readFile(exampleTxt, 'utf8')).toBe(txtText);
  expect(Buffer.byteLength(txtText)).toBe(106);
  expect(await readFile(exampleCsv, 'utf8')).toBe(csvText);
  expect(Buffer.byteLength(csvText)).toBe(94);
  const publishedTxtPdf = await readFile(exampleTxtPdf);
  expect(publishedTxtPdf.length).toBe(1006);
  const txtInfo = await pdfPages(publishedTxtPdf);
  expect(txtInfo.pages).toHaveLength(1);
  expect(txtInfo.sizes).toEqual([[612, 792]]);
  expect(txtInfo.pages[0]).toContain('PDF Converter check');
  expect(txtInfo.pages[0]).toContain('The words stay selectable');
  const publishedCsvPdf = await readFile(exampleCsvPdf);
  expect(publishedCsvPdf.length).toBe(1401);
  const csvInfo = await pdfPages(publishedCsvPdf);
  expect(csvInfo.pages).toHaveLength(1);
  expect(csvInfo.sizes).toEqual([[612, 792]]);
  expect(csvInfo.pages[0]).toContain('Item Quantity Price Status');
  expect(csvInfo.pages[0]).toContain('Folders 8 2.75 Waiting');

  // Steps quote the real controls; page choices name the verified caps.
  const steps = page.locator('.pc-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Convert file');
  await expect(steps).toContainText('Download converted file');
  await expect(page.locator('section[aria-labelledby="page-choices"]')).toContainText('4,000 px');
  await expect(page.locator('section[aria-labelledby="page-choices"]')).toContainText('30 pages');
  await expect(page.locator('section[aria-labelledby="page-choices"]')).toContainText('595.28 × 841.89 pt');

  // Unavailable paths: editable Office exports are not in this hub, and the dedicated server
  // pages' unconfigured message is quoted verbatim.
  const notHere = page.locator('section[aria-labelledby="not-in-this-hub"]');
  await expect(notHere).toContainText('PDF to Word conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.');
  await expect(notHere.locator('a[href="/pdf-tools/pdf-to-word/"]')).toBeVisible();
  await expect(notHere.locator('a[href="/pdf-tools/pdf-to-excel/"]')).toBeVisible();
  await expect(notHere.locator('a[href="/pdf-tools/pdf-to-powerpoint/"]')).toBeVisible();

  // Limits carry the verified caps; failures quote the processor messages verbatim.
  const limits = page.locator('.pc-rows').first();
  await expect(limits).toContainText('10 MB');
  await expect(limits).toContainText('256 KiB');
  await expect(limits).toContainText('262,144 bytes');
  await expect(limits).toContainText('50 pages');
  await expect(limits).toContainText('200 rows');
  await expect(limits).toContainText('24 megapixels');
  await expect(limits).toContainText('8,192 px');
  const failures = page.locator('section[aria-labelledby="limits-errors"]');
  await expect(failures).toContainText('This file could not be converted. Check that it is an unlocked PDF, valid UTF-8 TXT/CSV/HTML, or supported image.');
  await expect(failures).toContainText('The text document contains characters outside the supported Western European PDF font.');
  await expect(failures).toContainText('Export up to 30 pages at a time. Enter a smaller page range.');
  await expect(failures).toContainText('This PDF is encrypted. Choose an unlocked copy and try again.');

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

test('pdf-converter worked example replays through the real controls: TXT becomes a selectable Letter PDF locally, then verbatim refusals', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads = trackUploads(page);

  // Replay mirrors the existing converter coverage: same filechooser flow, same
  // "Convert file" button, same download name as ui-smallpdf-layout's TXT case.
  await page.goto('/pdf-tools/pdf-converter/');
  await choose(page, 'notes.txt', 'text/plain', await readFile(exampleTxt));
  await page.getByRole('button', { name: 'Convert file' }).click();
  const converted = await downloadConverted(page, 'notes.pdf');
  const info = await pdfPages(converted);
  expect(info.pages).toHaveLength(1);
  expect(info.sizes).toEqual([[612, 792]]);
  expect(info.pages[0]).toContain('PDF Converter check');
  expect(info.pages[0]).toContain('This note travelled from TXT to PDF.');
  expect(info.pages[0]).toContain('The words stay selectable; the page is US Letter.');

  // A character outside the typesetting font set stops the TXT conversion with the published message.
  await page.goto('/pdf-tools/pdf-converter/');
  await choose(page, 'notes.txt', 'text/plain', Buffer.from('Converter check 😀', 'utf8'));
  await page.getByRole('button', { name: 'Convert file' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'The text document contains characters outside the supported Western European PDF font.' }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download converted file/ })).toBeHidden();

  // A PDF over the 30-page export cap is refused whole, not partly exported.
  await page.goto('/pdf-tools/pdf-converter/');
  const longPdf = await PDFDocument.create();
  for (let index = 0; index < 31; index += 1) longPdf.addPage([240, 320]);
  await choose(page, 'long.pdf', 'application/pdf', Buffer.from(await longPdf.save()));
  await page.getByRole('button', { name: 'Convert file' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Export up to 30 pages at a time. Enter a smaller page range.' }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download converted file/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('pdf-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-converter/');
    await expect(page.locator('.pc-example-grid')).toBeVisible();
    await expect(page.locator('.pc-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pc-example-grid')).toHaveCount(0);
});
