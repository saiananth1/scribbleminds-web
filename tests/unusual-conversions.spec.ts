import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Ticket 12 seams under test:
//   S1 public tool pages (browser workflow for RTF/EPUB->PDF and ZIP->PDFs,
//      all on-device through the shared LibreOffice WASM engine).
//
// Run this file with --workers=1: the engine holds about 1.3 GB per page
// lifetime, so parallel projects would exhaust memory. Serial also keeps the
// ZIP multi-document conversions bounded.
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

test('a guest converts an RTF file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/rtf-to-pdf/');
  expect(response?.status()).toBe(200);

  const rtf = await readFile(new URL('./fixtures/office/memo.rtf', import.meta.url));
  await choose(page, 'Choose RTF', 'memo.rtf', rtf, 'text/rtf');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await expect(page.locator('[data-generic-workspace]').getByText('First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Convert RTF to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('memo.pdf');
  const pages = await readPdfText((await download.path())!);
  const text = pages.join('\n');
  expect(text).toContain('Scribbleminds RTF Memo');
  expect(text).toContain('40');
  expect(text).toContain('50');
  expect(text).toContain('Paper');
  expect(text).toContain('Reyes');
  expect(apiTraffic).toEqual([]);
});

test('rtf-to-pdf rejects wrong-type and oversize files without uploading', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/rtf-to-pdf/');
  await choose(page, 'Choose RTF', 'notes.txt', Buffer.from('plain text is not rich text'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await choose(
    page, 'Choose RTF', 'big.rtf', Buffer.alloc(11 * 1024 * 1024, 0),
    'text/rtf',
  );
  await expect(page.getByText(/exceeds/i)).toBeVisible();
  expect(posts).toEqual([]);
});

test('a guest converts a mixed ZIP archive to individual PDFs with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/zip-to-pdf/');
  expect(response?.status()).toBe(200);

  const mixed = await readFile(new URL('./fixtures/office/mixed.zip', import.meta.url));
  await choose(page, 'Choose ZIP', 'mixed.zip', mixed, 'application/zip');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await page.getByRole('button', { name: 'Convert ZIP to PDFs' }).click();
  // All three supported entries (RTF, XLSX, and TXT) convert cleanly.
  await expect(page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true })).toBeVisible({ timeout: 120_000 });
  const memoDownloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true }).click();
  const memoDownload = await memoDownloading;
  expect(memoDownload.suggestedFilename()).toBe('memo.pdf');
  expect((await readPdfText((await memoDownload.path())!)).join('\n')).toContain('Scribbleminds RTF Memo');
  const budgetDownloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true }).click();
  const budgetDownload = await budgetDownloading;
  expect(budgetDownload.suggestedFilename()).toBe('budget.pdf');
  const budgetText = (await readPdfText((await budgetDownload.path())!)).join('\n');
  expect(budgetText).toContain('Scribbleminds Budget Review');
  expect(budgetText).toContain('40');
  const readmeDownloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF readme.pdf', exact: true }).click();
  const readmeDownload = await readmeDownloading;
  expect(readmeDownload.suggestedFilename()).toBe('readme.pdf');
  // The shared result infrastructure bundles every PDF behind Download all.
  const allDownloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download all (.zip)', exact: true }).click();
  const allDownload = await allDownloading;
  expect(allDownload.suggestedFilename()).toBe('mixed-pages.zip');
  const bundled = Buffer.from(await readFile((await allDownload.path())!));
  expect(bundled.subarray(0, 2).toString()).toBe('PK');
  expect(bundled.includes('memo.pdf')).toBe(true);
  expect(bundled.includes('budget.pdf')).toBe(true);
  expect(bundled.includes('readme.pdf')).toBe(true);
  expect(apiTraffic).toEqual([]);
});

test('zip-to-pdf converts only supported entries and names Pages/HWP skips', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/pdf-tools/zip-to-pdf/');
  const bundle = await readFile(new URL('./fixtures/office/pages-hwp.zip', import.meta.url));
  await choose(page, 'Choose ZIP', 'pages-hwp.zip', bundle, 'application/zip');
  await page.getByRole('button', { name: 'Convert ZIP to PDFs' }).click();
  // Unverified formats are never faked: they are skipped by name while the
  // supported RTF entry still converts.
  await expect(page.getByText(/Skipped 2 unsupported files: draft\.pages, report\.hwp/)).toBeVisible({ timeout: 120_000 });
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('memo.pdf');
  expect((await readPdfText((await download.path())!)).join('\n')).toContain('Scribbleminds RTF Memo');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(1);
});

// Minimal stored-entry ZIP writer for guard probes: the reader enforces the
// declared central-directory sizes before touching entry data, so tiny files
// exercise the too-many/too-large/encrypted paths.
function craftZip(entries: { name: string; data: Buffer; flags?: number; declared?: number }[], count?: number) {
  const encoder = new TextEncoder();
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { name, data, flags = 0, declared } of entries) {
    const raw = encoder.encode(name);
    const size = declared ?? data.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(flags, 8);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(raw.length, 26);
    chunks.push(local, Buffer.from(raw), data);
    offset += 30 + raw.length + data.length;
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(0x0800 | flags, 8);
    record.writeUInt32LE(size, 20);
    record.writeUInt32LE(size, 24);
    record.writeUInt16LE(raw.length, 28);
    record.writeUInt32LE(offset - data.length - raw.length - 30, 42);
    central.push(record, Buffer.from(raw));
  }
  const total = count ?? entries.length;
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(total, 8);
  end.writeUInt16LE(total, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}

test('zip-to-pdf enforces entry-count, size, encryption, and type guards', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/zip-to-pdf/');

  await choose(page, 'Choose ZIP', 'notes.txt', Buffer.from('plain text is not an archive'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await choose(page, 'Choose ZIP', 'fake.zip', Buffer.from('definitely not a zip archive at all'), 'application/zip');
  await page.getByRole('button', { name: 'Convert ZIP to PDFs' }).click();
  await expect(page.locator('[data-error]')).toContainText('could not be read as a ZIP archive');

  const many = craftZip(Array.from({ length: 21 }, (_, index) => ({ name: `file-${index}.txt`, data: Buffer.from('x') })));
  await choose(page, 'Upload again', 'many.zip', many, 'application/zip');
  await page.getByRole('button', { name: 'Convert ZIP to PDFs' }).click();
  await expect(page.locator('[data-error]')).toContainText('more than 20 files');

  const bomb = craftZip([{ name: 'huge.rtf', data: Buffer.from('{\\rtf tiny}'), declared: 11 * 1024 * 1024 }]);
  await choose(page, 'Upload again', 'bomb.zip', bomb, 'application/zip');
  await page.getByRole('button', { name: 'Convert ZIP to PDFs' }).click();
  await expect(page.locator('[data-error]')).toContainText('exceed the size guard');

  const locked = craftZip([{ name: 'secret.rtf', data: Buffer.from('{\\rtf locked}'), flags: 0x1 }]);
  await choose(page, 'Upload again', 'locked.zip', locked, 'application/zip');
  await page.getByRole('button', { name: 'Convert ZIP to PDFs' }).click();
  await expect(page.locator('[data-error]')).toContainText('This archive is password-protected.');

  await choose(page, 'Upload again', 'big.zip', Buffer.alloc(11 * 1024 * 1024, 0), 'application/zip');
  await expect(page.locator('#file-archive-error')).toContainText('exceeds');
  expect(posts).toEqual([]);
});

test('an app-route guest converts RTF to PDF', async ({ page }) => {
  test.setTimeout(240_000);
  const response = await page.goto('/app/rtf-to-pdf/');
  expect(response?.status()).toBe(200);
  const rtf = await readFile(new URL('./fixtures/office/memo.rtf', import.meta.url));
  await choose(page, 'Choose RTF', 'memo.rtf', rtf, 'text/rtf');
  await page.getByRole('button', { name: 'Convert RTF to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true }).click({ timeout: 120_000 });
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('memo.pdf');
  expect((await readPdfText((await download.path())!)).join('\n')).toContain('Scribbleminds RTF Memo');
});
test('a keyboard-only guest converts RTF to PDF at 320px width', async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/pdf-tools/rtf-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined).catch(() => undefined));
  // Safari moves Tab through form controls only; Option+Tab reaches every
  // control including buttons and links. Chromium reaches all with plain Tab.
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const pressTab = () => page.keyboard.press(tabKey);

  const chooseButton = page.getByRole('button', { name: 'Choose RTF', exact: true });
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
      const rtf = await readFile(new URL('./fixtures/office/memo.rtf', import.meta.url));
      await picker.setFiles({ name: 'memo.rtf', mimeType: 'text/rtf', buffer: rtf });
      opened = true;
    }
  }
  expect(opened).toBe(true);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();

  const convertButton = page.getByRole('button', { name: 'Convert RTF to PDF', exact: true });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await convertButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(convertButton).toBeFocused();
  await convertButton.press('Enter');
  const downloadLink = page.getByRole('link', { name: 'Download PDF memo.pdf', exact: true });
  await expect(downloadLink).toBeVisible({ timeout: 120_000 });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await downloadLink.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(downloadLink).toBeFocused();
  const downloading = page.waitForEvent('download');
  await downloadLink.press('Enter');
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('memo.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages.join('\n')).toContain('Scribbleminds RTF Memo');
});
