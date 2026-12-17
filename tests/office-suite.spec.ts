import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Keep the memory-intensive browser conversion tests serial.
test.describe.configure({ mode: 'serial' });

async function choose(page: Page, label: string, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label, exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Independent pdf.js verification. The full text is collected (done) before
// the document is destroyed: destroying the task early aborts the worker and
// can hang teardown (see the LO-WASM teardown caveat in the Phase-0 notes).
async function readPdfText(path: string) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  let done = false;
  let pages: string[] = [];
  try {
    const pdf = await task.promise;
    const out: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      out.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    pages = out;
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

test('a guest converts an Excel file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/excel-to-pdf/');
  expect(response?.status()).toBe(200);

  const xlsx = await readFile(new URL('./fixtures/office/budget.xlsx', import.meta.url));
  await choose(page, 'Choose Excel', 'budget.xlsx', xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await expect(page.locator('[data-generic-workspace]').getByText('First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Convert Excel to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('budget.pdf');
  const pages = await readPdfText((await download.path())!);
  const text = pages.join('\n');
  // Sheet strings, both sheets, and LO-evaluated formula results (B3*10=40, B4*25=50).
  expect(text).toContain('Scribbleminds Budget Review');
  expect(text).toContain('Paper');
  expect(text).toContain('40');
  expect(text).toContain('50');
  expect(text).toContain('Second sheet carryover line');
  // The defined print area (A1:C4) keeps sheet 1 on one page; sheet 2 is page 2.
  expect(pages).toHaveLength(2);
  expect(apiTraffic).toEqual([]);
});

test('a guest converts a PowerPoint file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/powerpoint-to-pdf/');
  expect(response?.status()).toBe(200);

  const pptx = await readFile(new URL('./fixtures/office/deck.pptx', import.meta.url));
  await choose(page, 'Choose PowerPoint', 'deck.pptx', pptx, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await page.getByRole('button', { name: 'Convert PowerPoint to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF deck.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('deck.pdf');
  const pages = await readPdfText((await download.path())!);
  const text = pages.join('\n');
  expect(text).toContain('Scribbleminds Launch Deck');
  expect(text).toContain('First bullet');
  expect(text).toContain('Second bullet');
  expect(text).toContain('Reyes');
  expect(text).toContain('Amelia');
  expect(apiTraffic).toEqual([]);
});

test('a guest converts ODS and ODP files to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });

  await page.goto('/pdf-tools/ods-to-pdf/');
  const ods = await readFile(new URL('./fixtures/office/ledger.ods', import.meta.url));
  await choose(page, 'Choose ODS', 'ledger.ods', ods, 'application/vnd.oasis.opendocument.spreadsheet');
  await page.getByRole('button', { name: 'Convert ODS to PDF' }).click();
  let downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF ledger.pdf', exact: true }).click();
  let download = await downloading;
  expect(download.suggestedFilename()).toBe('ledger.pdf');
  let text = (await readPdfText((await download.path())!)).join('\n');
  expect(text).toContain('Scribbleminds');
  expect(text).toContain('Paper');
  expect(text).toContain('40');
  expect(text).toContain('50');

  await page.goto('/pdf-tools/odp-to-pdf/');
  const odp = await readFile(new URL('./fixtures/office/slides.odp', import.meta.url));
  await choose(page, 'Choose ODP', 'slides.odp', odp, 'application/vnd.oasis.opendocument.presentation');
  await page.getByRole('button', { name: 'Convert ODP to PDF' }).click();
  downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF slides.pdf', exact: true }).click();
  download = await downloading;
  expect(download.suggestedFilename()).toBe('slides.pdf');
  text = (await readPdfText((await download.path())!)).join('\n');
  expect(text).toContain('Scribbleminds ODP Slides');
  expect(text).toContain('First point');
  expect(text).toContain('Second point');
  expect(apiTraffic).toEqual([]);
});

test('excel-to-pdf rejects wrong-type and oversize files without uploading', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/excel-to-pdf/');
  await choose(page, 'Choose Excel', 'notes.txt', Buffer.from('plain text is not a spreadsheet'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await choose(
    page, 'Choose Excel', 'big.xlsx', Buffer.alloc(11 * 1024 * 1024, 0),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  await expect(page.getByText(/exceeds/i)).toBeVisible();
  expect(posts).toEqual([]);
});

test('a keyboard-only guest converts Excel to PDF at 320px width', async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/pdf-tools/excel-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined).catch(() => undefined));
  // Safari moves Tab through form controls only; Option+Tab reaches every
  // control including buttons and links. Chromium reaches all with plain Tab.
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const pressTab = () => page.keyboard.press(tabKey);

  const chooseButton = page.getByRole('button', { name: 'Choose Excel', exact: true });
  await expect(chooseButton).toBeEnabled();
  for (let tab = 0; tab < 60; tab += 1) {
    if (await chooseButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(chooseButton).toBeFocused();
  let opened = false;
  for (let attempt = 0; attempt < 3 && !opened; attempt += 1) {
    const seen = page.waitForEvent('filechooser', { timeout: 10_000 }).catch(() => null);
    await chooseButton.press('Enter');
    const picker = await seen;
    if (picker) {
      const xlsx = await readFile(new URL('./fixtures/office/budget.xlsx', import.meta.url));
      await picker.setFiles({
        name: 'budget.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: xlsx,
      });
      opened = true;
    }
  }
  expect(opened).toBe(true);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();

  const convertButton = page.getByRole('button', { name: 'Convert Excel to PDF', exact: true });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await convertButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(convertButton).toBeFocused();
  await convertButton.press('Enter');
  const downloadLink = page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true });
  await expect(downloadLink).toBeVisible({ timeout: 120_000 });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await downloadLink.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(downloadLink).toBeFocused();
  const downloading = page.waitForEvent('download');
  await downloadLink.press('Enter');
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('budget.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages.join('\n')).toContain('Scribbleminds Budget Review');
});
