import { expectCompactLanding } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function pageText(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    return content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : []));
  } finally {
    await task.destroy();
  }
}

async function pick(page: Page, bytes: Uint8Array) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

test('crop-pdf-pages landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/crop-pdf-pages/');
  const app = await page.goto('/app/crop-pdf-pages/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('crop guide hint names the missing condition until the viewed page is checked', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]).drawText('Kept text', { x: 24, y: 180, size: 14 });
  pdf.addPage([240, 360]);

  await page.goto('/pdf-tools/crop-pdf-pages/');
  await pick(page, await pdf.save());

  // Pages start unchecked on the public page: a margin alone shows no guide.
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('10');
  await expect(page.getByText('Check this page to preview its crop guide.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-crop-mask]')).toBeHidden();

  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await expect(page.locator('[data-crop-mask]')).toBeVisible();
});

test('crop-pdf-pages synthetic artifact from the public tool keeps hidden text recoverable and page 2 unchanged', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([240, 360]);
  first.drawText('Hidden header', { x: 24, y: 325, size: 14 });
  first.drawText('Kept text', { x: 24, y: 180, size: 14 });
  pdf.addPage([240, 360]);

  await page.goto('/pdf-tools/crop-pdf-pages/');
  await pick(page, await pdf.save());
  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('20');

  await page.getByRole('button', { name: 'Crop selected pages' }).click();
  const downloadLink = page.getByRole('link', { name: /Download PDF/ });
  await expect(downloadLink).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe('synthetic-cropped.pdf');
  const bytes = await readFile((await download.path())!);

  const restored = await PDFDocument.load(bytes);
  expect(restored.getPageCount()).toBe(2);
  expect(restored.getPage(0).getCropBox()).toMatchObject({ x: 0, y: 0, width: 240, height: 288 });
  expect(restored.getPage(1).getCropBox()).toMatchObject({ x: 0, y: 0, width: 240, height: 360 });
  await expect(pageText(new Uint8Array(bytes))).resolves.toEqual(['Kept text']);
  // Resetting page 1's CropBox reveals the hidden header text again: cropping
  // hid it, it did not delete it.
  restored.getPage(0).setCropBox(0, 0, 240, 360);
  await expect(pageText(new Uint8Array(await restored.save()))).resolves.toContain('Hidden header');
});
