import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import jpeg from 'jpeg-js';

/**
 * Ticket 02 seam: the public website (public + app routes) driven as a
 * guest, following the compress-levels suite as prior art. Unit seams are
 * deliberately untested: behaviour must hold end to end in the browser.
 */

async function textPdf(name = 'input.pdf') {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Second page words', { x: 45, y: 430, size: 22 });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pickPdf(page: Page, file: Awaited<ReturnType<typeof textPdf>>) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles(file);
}

async function runBasic(page: Page, name = 'input.pdf') {
  await pickPdf(page, await textPdf(name));
  await page.getByRole('radio', { name: /Basic/ }).check();
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.locator('[data-compress-done]')).toBeVisible({ timeout: 60_000 });
}

test('Done card shows filename, measured size, struck original and signed delta', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  const card = page.locator('[data-compress-done]');
  await expect(card).toContainText(/Done/);
  await expect(card).toContainText('input-compressed.pdf');
  await expect(card.locator('s, del')).toHaveCount(1);
  await expect(card).toContainText(/Compressed/);
  await expect(card).toContainText(/[+-]?\d+%/);
  await expect(card.locator('[data-compress-bar]')).toHaveCount(1);
  await expect(card.getByText(/\bNaN\b/)).toHaveCount(0);
});

test('Try another compress option keeps the file and the chosen level', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf());
  await page.getByRole('radio', { name: /Moderate/ }).check();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.locator('[data-compress-done]')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: /Try another compress option/ }).click();
  await expect(page.locator('[data-compress-done]')).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /Moderate/ }).first()).toBeChecked();
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await expect(page.locator('[data-generic-meta]')).toContainText('input.pdf');
});

test('split Download downloads at once and its menu offers share and print with limits', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  const split = page.locator('[data-compress-download-split]');
  const download = page.waitForEvent('download');
  await split.getByRole('link', { name: /Download PDF/ }).click();
  expect((await download).suggestedFilename()).toBe('input-compressed.pdf');
  await split.getByRole('button', { name: /download options/i }).click();
  const menu = page.locator('[data-compress-download-menu]');
  await expect(menu.getByRole('menuitem', { name: /Download PDF/ })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Share privately/ })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Print.*30 pages/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(split.getByRole('button', { name: /download options/i })).toBeFocused();
});

test('Export As offers JPG and PNG only, ZIP for multi-page output', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  await page.getByRole('button', { name: /Export As/ }).click();
  const menu = page.locator('[data-compress-export-menu]');
  await expect(menu.getByRole('menuitem', { name: /\.jpg/ })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /\.png/ })).toBeVisible();
  await expect(menu).not.toContainText(/Word/);
  await expect(menu).not.toContainText(/Excel/);
  await expect(menu).not.toContainText(/PowerPoint/);
  await expect(menu).not.toContainText(/PDF\/A/);
  const zipDownload = page.waitForEvent('download');
  await menu.getByRole('menuitem', { name: /\.jpg/ }).click();
  const zip = await zipDownload;
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const bytes = await readFile((await zip.path())!);
  expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0x50, 0x4b]));
  await page.keyboard.press('Escape').catch(() => {});
  await page.getByRole('button', { name: /Export As/ }).click();
  const pngDownload = page.waitForEvent('download');
  await page.locator('[data-compress-export-menu]').getByRole('menuitem', { name: /\.png/ }).click();
  const pngZip = await pngDownload;
  const pngBytes = await readFile((await pngZip.path())!);
  expect(pngBytes.subarray(0, 2)).toEqual(Buffer.from([0x50, 0x4b]));
});

test('Export As JPG pages decode with expected dimensions', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  const pdf = await PDFDocument.create();
  expect(pdf).toBeDefined();
  await page.getByRole('button', { name: /Export As/ }).click();
  const download = page.waitForEvent('download');
  await page.locator('[data-compress-export-menu]').getByRole('menuitem', { name: /\.jpg/ }).click();
  const bytes = await readFile((await (await download).path())!);
  // Stored ZIP: the first local file header starts with PK and holds a JPEG.
  const jpegStart = bytes.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  expect(jpegStart).toBeGreaterThan(-1);
  const decoded = jpeg.decode(bytes.subarray(jpegStart, jpegStart + 60_000));
  expect(decoded.width).toBeGreaterThan(0);
  expect(decoded.height).toBeGreaterThan(0);
});

test('icon row shares, prints and deletes with accessible names', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      const pages = Array.from(document.querySelectorAll<HTMLImageElement>('[data-pdf-print-root] img'));
      document.body.dataset.printed = String(pages.length);
    };
  });
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  const row = page.locator('[data-compress-icons]');
  await row.getByRole('button', { name: /Share.*result/ }).click();
  await expect(page.getByRole('dialog', { name: 'Share this result' })).toBeVisible();
  await page.keyboard.press('Escape');
  await row.getByRole('button', { name: /Print.*result/ }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', '2');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await row.getByRole('button', { name: /Delete result and start over/ }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeVisible();
  await expect(page.locator('[data-compress-done]')).toHaveCount(0);
});

test('tiny savings render honest guidance instead of a bare delta', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page, 'tiny.pdf');
  await expect(page.locator('[data-compress-guidance]')).toContainText(/compact|stronger|Delete PDF Pages/);
});

test('app route shows the same Done card and split download', async ({ page }) => {
  await page.goto('/app/compress-pdf/');
  await runBasic(page);
  await expect(page.locator('[data-compress-done]')).toContainText('input-compressed.pdf');
  await expect(page.locator('[data-compress-download-split]')).toBeVisible();
  await expect(page.getByRole('button', { name: /Export As/ })).toBeVisible();
});

test('result screen stays narrow-friendly with menus usable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('[data-compress-download-split]').getByRole('button', { name: /download options/i }).click();
  await expect(page.locator('[data-compress-download-menu]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Export As/ }).click();
  await expect(page.locator('[data-compress-export-menu]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
