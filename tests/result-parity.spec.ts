import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import jpeg from 'jpeg-js';

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, size: 18 });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pick(page: Page, button: string, files: Awaited<ReturnType<typeof sourcePdf>>[]) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  await picker.setFiles(files);
}

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

/** Parse a stored (uncompressed) ZIP archive produced client-side by the tool. */
function readZipEntries(bytes: Buffer) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = new TextDecoder();
  if (view.getUint32(0, true) !== 0x04034b50) throw new Error('Not a ZIP archive');
  // Find End Of Central Directory.
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= 0; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error('ZIP End Of Central Directory not found');
  const count = view.getUint16(eocd + 10, true);
  let central = view.getUint32(eocd + 16, true);
  const entries: { name: string; data: Buffer }[] = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(central, true) !== 0x02014b50) throw new Error('Bad central directory entry');
    const method = view.getUint16(central + 10, true);
    const size = view.getUint32(central + 24, true);
    const nameLength = view.getUint16(central + 28, true);
    const extraLength = view.getUint16(central + 30, true);
    const commentLength = view.getUint16(central + 32, true);
    const headerOffset = view.getUint32(central + 42, true);
    const name = text.decode(bytes.subarray(central + 46, central + 46 + nameLength));
    if (method !== 0) throw new Error(`Unsupported ZIP method ${method} for ${name}`);
    const nameInLocal = view.getUint16(headerOffset + 26, true);
    const extraInLocal = view.getUint16(headerOffset + 28, true);
    const start = headerOffset + 30 + nameInLocal + extraInLocal;
    entries.push({ name, data: bytes.subarray(start, start + size) });
    central += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

test('a guest splits a PDF and downloads every part as one ZIP with a summary and Start over', async ({ page }) => {
  await page.goto('/pdf-tools/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B', 'C', 'D'])]);
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(4);
  // Result banner states completion, file count and total size.
  const ready = page.locator('[data-pdf-ready]');
  await expect(ready).toBeVisible();
  await expect(ready).toContainText('PDFs ready');
  await expect(ready).toContainText(/4 files · /);
  // Converted state is marked and the converted run button hides once ready.
  const run = page.locator('[data-run]');
  await expect(run).toHaveAttribute('data-converted', 'true');
  await expect(run).toBeHidden();
  // Download-all is promoted to primary while per-file downloads stay compact secondary buttons.
  const zipButton = page.getByRole('button', { name: /Download all.*zip/i });
  await expect(zipButton).toHaveClass(/\bbutton\b/);
  await expect(zipButton).not.toHaveClass(/\bsecondary\b/);
  await expect(links.first()).toHaveClass(/\bsecondary\b/);
  // Unified icon-tile "Or continue in" list includes Compress PDF and expands on demand.
  const cont = page.locator('[data-result-continue]');
  await expect(cont).toBeVisible();
  await expect(cont).toContainText('Compress PDF');
  await expect(cont.locator('li a img').first()).toBeVisible();
  // Download-all bundles every part with identical bytes to the individual downloads.
  const zip = await download(page, zipButton);
  expect(zip.name).toMatch(/\.zip$/);
  const entries = readZipEntries(zip.bytes);
  expect(entries.map(({ name }) => name)).toEqual([
    'source-page-1.pdf',
    'source-page-2.pdf',
    'source-page-3.pdf',
    'source-page-4.pdf',
  ]);
  for (const [index, entry] of entries.entries()) {
    const single = await download(page, links.nth(index));
    expect(entry.data).toEqual(single.bytes);
  }
  // Start over clears results and selection and returns to the upload state.
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(links).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeVisible();
});

test('a guest exports PDF pages as JPG with a ZIP bundle, summary and Start over', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  pdf.addPage([2400, 1800]);
  await page.goto('/pdf-tools/pdf-to-jpg/');
  await expect(page).toHaveTitle('PDF to JPG Converter — Save Whole Pages | Scribbleminds');
  await expect(page.locator('.guide-tip')).toContainText('Extract Images from PDF');
  const source = { name: 'local-only.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
  await pick(page, 'Choose PDF', [source]);
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  const links = page.getByRole('link', { name: /Download JPG/ });
  await expect(links).toHaveCount(2);
  const ready = page.locator('[data-pdf-ready]');
  await expect(ready).toBeVisible();
  await expect(ready).toContainText('Files ready');
  await expect(ready).toContainText(/2 files · /);
  const zip = await download(page, page.getByRole('button', { name: /Download all.*zip/i }));
  const entries = readZipEntries(zip.bytes);
  expect(entries.map(({ name }) => name)).toEqual(['local-only-page-1.jpg', 'local-only-page-2.jpg']);
  const dimensions = entries.map(({ data }) => {
    expect([...data.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    const { width, height } = jpeg.decode(data);
    return [width, height];
  });
  expect(dimensions).toEqual([[1190, 1684], [4000, 3000]]);
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(links).toHaveCount(0);
  await pick(page, 'Choose PDF', [source]);
  await page.getByLabel('Pages to export').fill('2');
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  const single = await download(page, links);
  expect(single.name).toBe('local-only-page-2.jpg');
  expect(single.bytes.equals(entries[1].data)).toBe(true);
});

test('a guest exporting PDF pages as PNG gets a ZIP bundle and a summary', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  pdf.addPage([2400, 1800]);
  await page.goto('/pdf-tools/pdf-to-png/');
  await pick(page, 'Choose PDF', [{ name: 'export-me.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  await page.getByRole('button', { name: 'Convert to PNG' }).click();
  await expect(page.getByRole('link', { name: /Download PNG/ })).toHaveCount(2);
  const ready = page.locator('[data-pdf-ready]');
  await expect(ready).toBeVisible();
  await expect(ready).toContainText('Files ready');
  await expect(ready).toContainText(/2 files · /);
  const zip = await download(page, page.getByRole('button', { name: /Download all.*zip/i }));
  const entries = readZipEntries(zip.bytes);
  expect(entries.map(({ name }) => name)).toEqual(['export-me-page-1.png', 'export-me-page-2.png']);
  for (const entry of entries) {
    expect([...entry.data.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  }
  expect(entries.map(({ data }) => [data.readUInt32BE(16), data.readUInt32BE(20)]))
    .toEqual([[1190, 1684], [4000, 3000]]);
});

test('a guest compressing a PDF sees a before/after size delta and can start over', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  await pick(page, 'Choose PDF', [{ name: 'shrink.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save({ useObjectStreams: false })) }]);
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible({ timeout: 60_000 });
  // Result card shows PDF ready, named download, before/after sizes, delta and savings bar.
  await expect(page.locator('[data-pdf-ready]')).toContainText('PDF ready');
  await expect(page.locator('[data-compress-download-split] a[download]')).toHaveAttribute('download', 'shrink-compressed.pdf');
  const card = page.locator('[data-compress-done]');
  await expect(card).toContainText(/Compressed/);
  await expect(card.locator('s')).toHaveCount(1);
  await expect(card).toContainText(/[+-]?\d+%/);
  await expect(card.locator('[data-compress-bar]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Start over', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('a guest converting a PDF to images in PDF Converter gets a ZIP bundle and Start over', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]);
  pdf.addPage([240, 360]);
  pdf.addPage([240, 360]);
  await page.goto('/pdf-tools/pdf-converter/');
  await pick(page, 'Choose file', [{ name: 'bundle.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  await page.getByRole('button', { name: 'Convert file' }).click();
  await expect(page.getByRole('link', { name: /Download converted file/ })).toHaveCount(3);
  const zip = await download(page, page.getByRole('button', { name: /Download all.*zip/i }));
  const entries = readZipEntries(zip.bytes);
  expect(entries).toHaveLength(3);
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByRole('link', { name: /Download converted file/ })).toHaveCount(0);
});

test('result actions reflow on a small phone and stay keyboard operable without uploads', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-to-jpg/');
  const origin = new URL(page.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    // blob:/data: URLs are browser-local (result thumbnails and downloads),
    // not network uploads.
    if (request.url().startsWith('blob:') || request.url().startsWith('data:')) return;
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });
  await pick(page, 'Choose PDF', [await sourcePdf('phone.pdf', ['One', 'Two'])]);
  await page.getByLabel('Pages to export').focus();
  const run = page.getByRole('button', { name: 'Convert to JPG' });
  for (let step = 0; step < 25; step += 1) {
    if (await run.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  // iOS WebKit tabs between text fields only (platform behaviour), so full
  // Tab order is asserted where the platform supports it.
  if (test.info().project.name === 'desktop-chromium') {
    await expect(run).toBeFocused();
  } else {
    await run.focus();
  }
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /Download JPG/ })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: /Download all.*zip/i }).press('Enter');
  await page.getByRole('button', { name: 'Start over' }).press('Enter');
  await expect(page.getByRole('link', { name: /Download JPG/ })).toHaveCount(0);
  expect(uploads).toEqual([]);
});
