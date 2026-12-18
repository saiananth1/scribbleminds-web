import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import jpeg from 'jpeg-js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function pick(page: Page, button: string, files: { name: string; mimeType: string; buffer: Buffer }[]) {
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

async function readPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return { numPages: pdf.numPages };
  } finally {
    await task.destroy();
  }
}

test('scan shows camera guidance and continue links after saving', async ({ page }) => {
  await page.goto('/pdf-tools/scan-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // Camera hint wiring: arming + dismiss announces guidance in the alert region.
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-pdf-workspace]');
    root?.setAttribute('data-camera-armed', 'true');
    root?.querySelector<HTMLInputElement>('[data-camera]')?.dispatchEvent(new Event('cancel'));
  });
  await expect(page.getByRole('alert')).toContainText('No photo was added');

  const photo = jpeg.encode({ width: 20, height: 14, data: Buffer.alloc(20 * 14 * 4, 128) });
  await pick(page, 'Choose images', [{ name: 'camera.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo.data) }]);
  await page.getByRole('button', { name: 'Save scanned PDF' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('scan.pdf');
  expect((await readPages(result.bytes)).numPages).toBe(1);
  const cont = page.locator('.pdf-result-continue');
  await expect(cont).toContainText('Make searchable (OCR)');
  await expect(cont.getByRole('link', { name: 'Make searchable (OCR)' })).toHaveAttribute('href', /pdf-ocr/);
});

test('images accepts webp and bmp stills with margins, totals and continue links', async ({ page }) => {
  await page.goto('/pdf-tools/images-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const webp = await readFile(new URL('./fixtures/image-tools/rgba.webp', import.meta.url));
  const bmp = await readFile(new URL('./fixtures/image-tools/red-and-transparent.bmp', import.meta.url));
  await pick(page, 'Choose images', [
    { name: 'still.webp', mimeType: 'image/webp', buffer: webp },
    { name: 'flat.bmp', mimeType: 'image/bmp', buffer: bmp },
  ]);
  await expect(page.locator('[data-status]')).toContainText('of 50 MB');
  await page.getByLabel('Margins').selectOption('small');
  await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
  await page.getByRole('button', { name: 'Create PDF' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('images.pdf');
  expect((await readPages(result.bytes)).numPages).toBe(2);
  const cont = page.locator('.pdf-result-continue');
  await expect(cont).toContainText('Merge PDFs');
  await expect(cont.getByRole('link', { name: 'Merge PDFs' })).toHaveAttribute('href', /merge-pdf/);
});

test('app route images-to-pdf builds and links continue to app tools', async ({ page }) => {
  await page.goto('/app/images-to-pdf/');
  const webp = await readFile(new URL('./fixtures/image-tools/rgba.webp', import.meta.url));
  await pick(page, 'Choose images', [{ name: 'still.webp', mimeType: 'image/webp', buffer: webp }]);
  await page.getByRole('button', { name: 'Create PDF' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('images.pdf');
  expect((await readPages(result.bytes)).numPages).toBe(1);
  await expect(page.locator('.pdf-result-continue').getByRole('link', { name: 'Merge PDFs' })).toHaveAttribute('href', /\/app\/merge-pdf\//);
});

test('converter image panel offers orientation and margins with continue links', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-converter/');
  const png = await readFile(new URL('./fixtures/red-and-transparent.png', import.meta.url));
  await pick(page, 'Choose file', [{ name: 'import.png', mimeType: 'image/png', buffer: png }]);
  await expect(page.locator('.converter-scope')).toHaveCount(0);
  await expect(page.locator('[data-converter-heading]')).toHaveText('Settings');
  await page.getByRole('button', { name: 'Landscape' }).click();
  await page.locator('[data-converter-margin]').selectOption('small');
  await page.getByRole('button', { name: 'Convert file' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download converted file/ }));
  expect(result.name).toBe('import.pdf');
  expect(result.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  await expect(page.locator('[data-result-continue]')).toContainText('Compress PDF');
});

test('converter shows the PDF output without extra instructions or OCR promises', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-converter/');
  const txt = Buffer.from('hello converter');
  await pick(page, 'Choose file', [{ name: 'note.txt', mimeType: 'text/plain', buffer: txt }]);
  await expect(page.locator('[data-converter-heading]')).toHaveText('Settings');
  await expect(page.locator('.converter-panel-note')).toHaveCount(0);
  await expect(page.getByText('searchable PDF')).toHaveCount(0);
});

test('converter accepts a bmp image to pdf', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-converter/');
  const bmp = await readFile(new URL('./fixtures/image-tools/red-and-transparent.bmp', import.meta.url));
  await pick(page, 'Choose file', [{ name: 'flat.bmp', mimeType: 'image/bmp', buffer: bmp }]);
  await page.getByRole('button', { name: 'Convert file' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download converted file/ }));
  expect(result.name).toBe('flat.pdf');
  expect(result.bytes.subarray(0, 5).toString()).toBe('%PDF-');
});
