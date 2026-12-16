import { expectCompactLanding } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const sectionIds = ['supported-jpegs', 'whole-page-instead', 'limits-and-run'];

async function pick(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles(files);
}

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

async function pngOnlyPdf() {
  const png = await readFile(new URL('./fixtures/red-and-transparent.png', import.meta.url));
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const image = await pdf.embedPng(new Uint8Array(png));
  const page = pdf.addPage([240, 240]);
  page.drawImage(image, { x: 20, y: 80, width: 80, height: 80 });
  page.drawText('PNG-style image only', { x: 20, y: 200, font });
  return Buffer.from(await pdf.save());
}

async function textOnlyPdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([240, 360]).drawText('Text only, no stored JPEG.', { x: 24, y: 240, font });
  return Buffer.from(await pdf.save());
}

test('extract-pdf-images landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/extract-pdf-images/');
  await page.goto('/app/extract-pdf-images/');
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
});

test('the fixture PDF extracts its original JPEG bytes exactly once in the browser', async ({ page }) => {
  const pdf = await readFile(new URL('./fixtures/examples/extract-pdf-images/report.pdf', import.meta.url));
  const original = await readFile(new URL('./fixtures/examples/extract-pdf-images/report-image-1.jpg', import.meta.url));

  await page.goto('/pdf-tools/extract-pdf-images/');
  await pick(page, [{ name: 'report.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  await page.getByRole('button', { name: 'Extract JPEGs' }).click();

  const link = page.getByRole('link', { name: /Download JPG/ });
  await expect(link).toHaveCount(1);
  const result = await download(page, link);
  expect(result.name).toBe('report-image-1.jpg');
  expect(result.bytes).toEqual(original);
});

test('PNG-only and text-only inputs produce no extractable images', async ({ page }) => {
  for (const [name, buffer] of [
    ['png-only.pdf', await pngOnlyPdf()],
    ['text-only.pdf', await textOnlyPdf()],
  ] as const) {
    await page.goto('/pdf-tools/extract-pdf-images/');
    await pick(page, [{ name, mimeType: 'application/pdf', buffer }]);
    await page.getByRole('button', { name: 'Extract JPEGs' }).click();
    await expect(page.locator('[data-error]')).toContainText(
      'No supported JPEG images were found. Use PDF to JPG or PDF to PNG to export whole pages.',
    );
    await expect(page.getByRole('link', { name: /Download JPG/ })).toHaveCount(0);
  }
});

for (const width of [320, 1280]) {
  test(`extract landing reflows without horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/extract-pdf-images/');
    await expect(page.locator('#guide-tip')).toBeVisible();
    for (const id of sectionIds) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
}
