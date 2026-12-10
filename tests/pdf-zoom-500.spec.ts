import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

async function sourcePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Zoom sharpness check', { x: 40, y: 300, size: 18 });
  pdf.addPage([400, 500]).drawText('Second page', { x: 40, y: 300, size: 18 });
  return Buffer.from(await pdf.save());
}

async function pickPdf(page: import('@playwright/test').Page, bytes: Buffer, name: string, button = 'Choose PDF') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button, exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: bytes });
}

test('pdf viewer zoom reaches 500% with sharper canvas and keyboard flow', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-viewer/');
  await pickPdf(page, await sourcePdf(), 'zoom.pdf');
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await expect(page.locator('[data-zoom]')).toHaveText('100%');

  const widthAt100 = await page.locator('[data-sheet] canvas').evaluate((n: HTMLCanvasElement) => n.width);
  expect(widthAt100).toBeGreaterThan(0);

  // Keyboard flow: focusing Zoom in and pressing Enter advances by 25%.
  await page.getByRole('button', { name: 'Zoom in' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-zoom]')).toHaveText('125%');

  // Click until max; wait for the label after each click so the async
  // repaint finishes before the next click (the button disables only then).
  const zoom = page.locator('[data-zoom]');
  for (let i = 0; i < 20; i += 1) {
    const before = await zoom.textContent();
    if (before === '500%') break;
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(zoom).not.toHaveText(before ?? '', { timeout: 15000 });
  }
  await expect(page.locator('[data-zoom]')).toHaveText('500%');
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeEnabled();

  // Canvas backing store must actually grow (not just CSS upscale).
  await expect.poll(async () => page.locator('[data-sheet] canvas').evaluate((n: HTMLCanvasElement) => n.width), { timeout: 15000 }).toBeGreaterThan(widthAt100 * 1.5);

  // Zoom back out to minimum via keyboard-accessible control.
  for (let i = 0; i < 25; i += 1) {
    const before = await zoom.textContent();
    if (before === '50%') break;
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect(zoom).not.toHaveText(before ?? '', { timeout: 15000 });
  }
  await expect(page.locator('[data-zoom]')).toHaveText('50%');
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
});

test('generic preview zoom reaches 500% with sharper canvas and keyboard flow', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await sourcePdf(), 'compress-zoom.pdf');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-zoom-label]')).toHaveText('100%');

  const widthAt100 = await page.locator('[data-generic-preview] canvas').first().evaluate((n: HTMLCanvasElement) => n.width);
  expect(widthAt100).toBeGreaterThan(0);

  // Keyboard flow on generic toolbar.
  await page.getByRole('button', { name: 'Zoom in' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-zoom-label]')).not.toHaveText('100%');

  // Click until max 500%, waiting for each async repaint to land first.
  const zoomLabel = page.locator('[data-zoom-label]');
  for (let i = 0; i < 15; i += 1) {
    const before = await zoomLabel.textContent();
    if (before === '500%') break;
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(zoomLabel).not.toHaveText(before ?? '', { timeout: 15000 });
  }
  await expect(page.locator('[data-zoom-label]')).toHaveText('500%');
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeDisabled();

  await expect.poll(async () => page.locator('[data-generic-preview] canvas').first().evaluate((n: HTMLCanvasElement) => n.width), { timeout: 15000 }).toBeGreaterThan(widthAt100);
});
