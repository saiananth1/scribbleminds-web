import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { fileURLToPath } from 'node:url';

const fixtures = (name: string) => fileURLToPath(new URL(`./fixtures/image-tools/${name}`, import.meta.url));

// AVIF encode/decode runs a heavy WASM pipeline; allow extra time on loaded machines.
const heavyTimeout = { timeout: 60_000 };

test('AVIF result shows an inline thumbnail and image continue links', async ({ page }) => {
  await page.goto('/image-tools/heic-to-avif/');
  await page.locator('input[type=file]').setInputFiles(fixtures('still.heic'));
  await page.getByRole('button', { name: 'Convert HEIC to AVIF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download image still\.avif/ })).toBeVisible(heavyTimeout);
  const thumb = page.locator('[data-result-list] img.result-image');
  await expect(thumb).toBeVisible();
  await expect(thumb).toHaveAttribute('src', /^blob:/);
  const nav = page.locator('[data-result-continue]');
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link', { name: /Compress Image/ })).toHaveAttribute('href', '/image-tools/compress-image/');
  await expect(nav.getByRole('link', { name: /Resize Image/ })).toHaveAttribute('href', '/image-tools/resize-image/');
  await expect(nav.getByRole('link', { name: /Images to PDF/ })).toHaveAttribute('href', '/pdf-tools/images-to-pdf/');
});

test('GIF result shows an inline thumbnail and app continue links on the app route', async ({ page }) => {
  await page.goto('/app/avif-to-gif/');
  await page.locator('input[type=file]').setInputFiles(fixtures('rgba.avif'));
  await page.getByRole('button', { name: 'Convert AVIF to GIF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download image rgba\.gif/ })).toBeVisible(heavyTimeout);
  const thumb = page.locator('[data-result-list] img.result-image');
  await expect(thumb).toBeVisible();
  await expect(thumb).toHaveAttribute('src', /^blob:/);
  const nav = page.locator('[data-result-continue]');
  await expect(nav.getByRole('link', { name: /Compress Image/ })).toHaveAttribute('href', '/app/compress-image/');
  await expect(nav.getByRole('link', { name: /Resize Image/ })).toHaveAttribute('href', '/app/resize-image/');
  await expect(nav.getByRole('link', { name: /Images to PDF/ })).toHaveAttribute('href', '/app/images-to-pdf/');
});

test('PDF result shows PDF continue links and Start over clears them', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const form = pdf.getForm();
  const field = form.createTextField('applicant_name');
  field.setText('Jordan Rivera');
  field.addToPage(pdf.addPage([240, 360]), { x: 60, y: 240, width: 120, height: 20 });
  form.updateFieldAppearances();
  const buffer = Buffer.from(await pdf.save());
  await page.goto('/pdf-tools/flatten-pdf/');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles([{ name: 'flat.pdf', mimeType: 'application/pdf', buffer }]);
  await page.getByRole('button', { name: 'Flatten PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const nav = page.locator('[data-compress-continue]');
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Merge' })).toHaveAttribute('href', '/pdf-tools/merge-pdf/');
  await expect(nav.getByRole('link', { name: 'Split' })).toHaveAttribute('href', '/pdf-tools/split-pdf/');
  await expect(nav.getByRole('link', { name: 'Sign' })).toHaveAttribute('href', '/pdf-tools/sign-pdf/');
  await nav.getByRole('button', { name: /Show more/ }).click();
  await expect(nav.getByRole('link', { name: 'Compress' })).toHaveAttribute('href', '/pdf-tools/compress-pdf/');
  await expect(nav.getByRole('link', { name: 'Protect' })).toHaveAttribute('href', '/pdf-tools/protect-pdf/');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await expect(nav).toBeHidden();
});

test('continue links and thumbnails reflow without horizontal scroll on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]);
  pdf.addPage([240, 360]);
  const buffer = Buffer.from(await pdf.save());
  await page.goto('/pdf-tools/pdf-to-jpg/');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles([{ name: 'phone.pdf', mimeType: 'application/pdf', buffer }]);
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  await expect(page.getByRole('link', { name: /Download JPG/ })).toHaveCount(2);
  await expect(page.locator('[data-result-continue]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for (const name of ['Compress Image', 'Resize Image', 'Images to PDF']) {
    await expect(page.locator('[data-result-continue]').getByRole('link', { name })).toBeVisible();
  }
});

test('PDF image export shows thumbnails plus image continue links', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]);
  pdf.addPage([240, 360]);
  const buffer = Buffer.from(await pdf.save());
  await page.goto('/pdf-tools/pdf-to-jpg/');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles([{ name: 'local-only.pdf', mimeType: 'application/pdf', buffer }]);
  await page.getByRole('button', { name: 'Convert to JPG' }).click();
  await expect(page.getByRole('link', { name: /Download JPG/ })).toHaveCount(2);
  await expect(page.locator('[data-result-list] img.result-image')).toHaveCount(2);
  const nav = page.locator('[data-result-continue]');
  await expect(nav.getByRole('link', { name: /Compress Image/ })).toHaveAttribute('href', '/image-tools/compress-image/');
});
