import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const sectionIds = ['embedded-not-rendered', 'supported-jpegs', 'whole-page-instead', 'limits-and-run'];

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

test('extract landing walks the embedded example, the JPEG gate, whole-page fallback and limits', async ({ page }) => {
  await page.goto('/pdf-tools/extract-pdf-images/');
  await expect(page).toHaveTitle('Extract Images from PDF — Original Embedded JPEGs | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /without re-encoding/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Extract Images from PDF');

  for (const id of [...sectionIds, 'faq-title']) {
    const heading = page.locator(`#${id}`);
    await expect(heading, id).toHaveCount(1);
    await expect(heading).toHaveAttribute('tabindex', '-1');
  }
  const nav = page.getByRole('navigation', { name: 'On this tool page' });
  for (const label of ['Embedded example', 'Supported JPEGs', 'Need the whole page?', 'Limits & run', 'FAQs']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }

  // Worked example: same JPEG on two pages downloads once; caption and PNG-style graphic do not.
  const example = page.getByRole('region', { name: 'One shared JPEG logo on two pages downloads once' });
  await expect(example).toContainText('report-image-1.jpg');
  await expect(example).toContainText('Caption: staff photograph stored as a JPEG.');
  await expect(example).toContainText('240 × 160 px');
  await expect(example).toContainText('4,504 bytes');
  await expect(example.getByRole('link', { name: /synthetic report\.pdf/ }))
    .toHaveAttribute('href', '/examples/extract-pdf-images/report.pdf');
  await expect(example.getByRole('link', { name: /report-image-1\.jpg \(4,504 bytes\)/ }))
    .toHaveAttribute('href', '/examples/extract-pdf-images/report-image-1.jpg');

  // Exact supported-format gate from the processor.
  const gate = page.locator('.epi-gate');
  await expect(gate).toContainText('DCTDecode');
  await expect(gate).toContainText('grayscale JPEG');
  await expect(gate).toContainText('CMYK');
  await expect(gate).toContainText('exactly 8');

  // Whole-page fallback and exact limits.
  const stack = page.locator('.tool-marketing-stack');
  await expect(stack).toContainText('PDF to JPG or PDF to PNG');
  await expect(page.getByRole('link', { name: 'PDF to JPG' }).first()).toHaveAttribute('href', '/pdf-tools/pdf-to-jpg/');
  await expect(page.getByRole('link', { name: 'Split PDF' }).first()).toHaveAttribute('href', '/pdf-tools/split-pdf/');
  for (const text of ['20 MB', '100 pages', '30 distinct supported JPEGs', '80 MB', 'No supported JPEG images were found']) {
    await expect(stack.getByText(text, { exact: false }).first()).toBeVisible();
  }

  // FAQ parity with structured data.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [, faq] = jsonLd['@graph'];
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((value) => value.trim())),
  );

  // App surface stays clean.
  await page.goto('/app/extract-pdf-images/');
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
});

test('the published synthetic PDF extracts its original JPEG bytes exactly once in the browser', async ({ page }) => {
  const pdf = await readFile(new URL('../public/examples/extract-pdf-images/report.pdf', import.meta.url));
  const original = await readFile(new URL('../public/examples/extract-pdf-images/report-image-1.jpg', import.meta.url));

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
    await expect(page.locator('#embedded-not-rendered')).toBeVisible();
    await expect(page.locator('.epi-sheet')).toHaveCount(2);
    await expect(page.locator('.epi-fig img')).toBeVisible();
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
