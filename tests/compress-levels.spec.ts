import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function textPdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Second page words', { x: 45, y: 430, size: 22 });
  return pdf.save();
}

/** Photo-like two-page fixture: large JPEG page images, no embedded text. */
async function scanPdf() {
  const pages: Buffer[] = [];
  for (let index = 0; index < 2; index += 1) {
    const raw = randomBytes(1200 * 1500 * 3);
    const photo = await sharp(raw, { raw: { width: 1200, height: 1500, channels: 3 } })
      .blur(6)
      .jpeg({ quality: 95 })
      .toBuffer();
    pages.push(photo);
  }
  const pdf = await PDFDocument.create();
  for (const photo of pages) {
    const image = await pdf.embedJpg(photo);
    pdf.addPage([600, 750]).drawImage(image, { x: 0, y: 0, width: 600, height: 750 });
  }
  return pdf.save();
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const sizes: { width: number; height: number }[] = [];
    const texts: string[] = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const sheet = await document.getPage(index);
      const viewport = sheet.getViewport({ scale: 1 });
      sizes.push({ width: viewport.width, height: viewport.height });
      const content = await sheet.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
    }
    return { pages: document.numPages, sizes, texts };
  } finally {
    await task.destroy();
  }
}

function trackPrivateRequests(page: Page) {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) {
      seen.push(`${request.method()} ${request.url()}`);
    }
  });
  return seen;
}

test('compress offers Basic, Moderate, and Strong with per-level consequences', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf());
  const group = page.getByRole('radiogroup', { name: /strength/i });
  await expect(group).toBeVisible();
  await expect(page.getByRole('radio', { name: /Basic/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Moderate/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Strong/ })).toBeVisible();
  await expect(group).toContainText(/selectable text/);
  await expect(group).toContainText(/heavier image compression/);
});

test('compress shows an approximate estimate per level before running', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf());
  const estimate = page.locator('[data-compress-estimate]');
  await expect(estimate).toContainText('~', { timeout: 30_000 });
  await expect(estimate).toContainText(/approximate/i);
  await page.getByRole('radio', { name: /Strong/ }).check();
  await expect(estimate).toContainText('~', { timeout: 30_000 });
  await expect(estimate).toContainText(/approximate/i);
});

test('Basic keeps selectable text and reports a measured delta', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const privateRequests = trackPrivateRequests(page);
  await pickPdf(page, await textPdf());
  await page.getByRole('radio', { name: /Basic/ }).check();
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const summary = page.locator('[data-result-summary]');
  await expect(summary).toContainText(/Done.*→.*\([+-]?\d+%\)/);
  await expect(summary.getByText(/\bNaN\b/)).toHaveCount(0);
  const output = await downloadPdf(page);
  expect((await downloadPdf(page)).length).toBeGreaterThan(0);
  const parsed = await readText(output);
  expect(parsed.pages).toBe(2);
  expect(parsed.sizes).toEqual([
    { width: 400, height: 500 },
    { width: 400, height: 500 },
  ]);
  expect(parsed.texts.join(' ')).toContain('Original PDF text');
  expect(privateRequests).toEqual([]);
});

test('Moderate and Strong shrink a scan below Basic, Strong smallest', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/pdf-tools/compress-pdf/');
  const input = await scanPdf();
  expect(input.length).toBeGreaterThan(100_000);

  await pickPdf(page, input, 'scan.pdf');
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const basic = await downloadPdf(page);
  const basicParsed = await readText(basic);
  expect(basicParsed.pages).toBe(2);

  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, input, 'scan.pdf');
  await page.getByRole('radio', { name: /Moderate/ }).check();
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const moderate = await downloadPdf(page);
  const moderateParsed = await readText(moderate);
  expect(moderateParsed.pages).toBe(2);
  expect(moderateParsed.sizes).toEqual([
    { width: 600, height: 750 },
    { width: 600, height: 750 },
  ]);
  expect(moderateParsed.texts.join('')).toBe('');
  expect(moderate.length).toBeLessThan(basic.length);

  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, input, 'scan.pdf');
  await page.getByRole('radio', { name: /Strong/ }).check();
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const strong = await downloadPdf(page);
  const strongParsed = await readText(strong);
  expect(strongParsed.pages).toBe(2);
  expect(strongParsed.sizes).toEqual([
    { width: 600, height: 750 },
    { width: 600, height: 750 },
  ]);
  expect(strongParsed.texts.join('')).toBe('');
  expect(strong.length).toBeLessThanOrEqual(moderate.length);
});

test('compress keeps the same stem filename and level-agnostic download name', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf(), 'report.pdf');
  await page.getByRole('radio', { name: /Strong/ }).check();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  expect((await download).suggestedFilename()).toBe('report-compressed.pdf');
});

test('compress rejects invalid, encrypted, and oversize inputs before running', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a pdf'),
  });
  await expect(page.getByText(/is not a supported file type/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  await page.goto('/app/compress-pdf/');
  await pickPdf(page, Buffer.from(new Uint8Array(11 * 1024 * 1024)), 'big.pdf');
  await expect(page.locator('[data-group-error]')).toContainText(/exceeds/);
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('compress rejects an encrypted PDF with the existing message', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/protect-pdf/');
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Secret words', { x: 45, y: 430, size: 22 });
  await pickPdf(page, await pdf.save());
  await page.getByLabel('Open password', { exact: true }).fill('scan-secret-1');
  await page.getByLabel('Confirm password', { exact: true }).fill('scan-secret-1');
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const locked = await downloadPdf(page);

  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, locked, 'locked.pdf');
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  // Existing structural-path rejection for encrypted input (qpdf-worker untouched).
  await expect(page.getByRole('alert')).toContainText(/could not be processed/);
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  // The raster path rejects the same file with its own specific message.
  await page.getByRole('radio', { name: /Moderate/ }).check();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/encrypted/i);
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('compress works with keyboard and stays narrow-friendly', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await page.goto('/app/compress-pdf/');
  const privateRequests = trackPrivateRequests(page);
  await pickPdf(page, await textPdf());
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  expect(await fitsViewport()).toBe(true);
  const moderate = page.getByRole('radio', { name: /Moderate/ });
  await page.getByRole('radio', { name: /Basic/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(moderate).toBeChecked();
  const run = page.getByRole('button', { name: 'Compress PDF', exact: true });
  await run.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  expect(await fitsViewport()).toBe(true);
  const output = await downloadPdf(page);
  expect(output.length).toBeGreaterThan(0);
  expect(privateRequests).toEqual([]);
  expect(isMobile).toBeDefined();
});
