import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: a generated 3-page, 300 x 400 pt PDF (1,981 bytes) with a
// distinct red/green/blue heading band per page. page-1/2/3.png beside it are
// scale-2 renders (600 x 800 px) of its pages, produced by
// .scratch/pdf-viewer-probe/probe.mjs with pdfjs-dist -- the same engine the
// viewer uses -- not screenshots of the viewer UI.
const examplePdf = fileURLToPath(new URL('./fixtures/examples/pdf-viewer/three-page-review.pdf', import.meta.url));
const examplePages = [1, 2, 3].map((n) =>
  fileURLToPath(new URL(`./fixtures/examples/pdf-viewer/page-${n}.png`, import.meta.url)),
);
const bandColours = [
  [217, 51, 51, 255],
  [31, 140, 76, 255],
  [38, 76, 217, 255],
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function pickExample(page: Page) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles(examplePdf);
}

function watchUploads(page: Page) {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  return uploads;
}

test('pdf-viewer landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-viewer/');
});

test('pdf-viewer test fixture runs through the real controls: navigate, jump, zoom, fit, print the complete document', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads = watchUploads(page);

  // Capture what the print path hands to window.print() instead of opening a dialog.
  await page.addInitScript(() => {
    window.print = () => {
      const pages = Array.from(document.querySelectorAll<HTMLImageElement>('[data-pdf-print-root] img'));
      document.body.dataset.printed = pages.map((image) => `${image.naturalWidth}x${image.naturalHeight}`).join(',');
    };
  });

  await page.goto('/pdf-tools/pdf-viewer/');
  await pickExample(page);

  // Opens on page 1 at 100%: one canvas, labelled preview, page field 1 of 3, Previous disabled.
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toHaveCount(1);
  await expect(page.locator('[data-page]')).toHaveValue('1');
  await expect(page.locator('[data-page-count]')).toHaveText('of 3');
  await expect(page.locator('[data-zoom]')).toHaveText('100%');
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next page' })).toBeEnabled();
  await expect(page.locator('[data-status]')).toContainText('3 pages');
  await expect(page.locator('[data-preview-status]')).toContainText('Page 1 ready.');

  // Next page replaces the canvas (still exactly one canvas) and updates the page label.
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('img', { name: 'Preview of page 2' })).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toHaveCount(1);
  await expect(page.locator('[data-page]')).toHaveValue('2');
  await expect(page.locator('[data-preview-status]')).toContainText('Page 2 ready.');

  // Zoom steps by 25 points, by click and by keyboard activation of the focused button.
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom]')).toHaveText('125%');
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.locator('[data-zoom]')).toHaveText('100%');
  await page.getByRole('button', { name: 'Zoom in' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-zoom]')).toHaveText('125%');

  // Page-field jump with Enter lands on page 3; zoom carries across the page change; Next disables.
  await page.locator('[data-page]').fill('3');
  await page.locator('[data-page]').press('Enter');
  await expect(page.getByRole('img', { name: 'Preview of page 3' })).toBeVisible();
  await expect(page.locator('[data-page]')).toHaveValue('3');
  await expect(page.locator('[data-zoom]')).toHaveText('125%');
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();

  // Fit width re-sets the zoom within the 50-500% range (exact value depends on stage width).
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.locator('[data-zoom]')).toHaveText('100%');
  await page.getByRole('button', { name: 'Fit width' }).click();
  const fitZoom = Number((await page.locator('[data-zoom]').textContent())?.replace('%', ''));
  expect(Number.isFinite(fitZoom)).toBe(true);
  expect(fitZoom).toBeGreaterThanOrEqual(50);
  expect(fitZoom).toBeLessThanOrEqual(500);
  await expect(page.getByRole('img', { name: 'Preview of page 3' })).toBeVisible();

  // Print PDF while viewing page 3 still sends all three pages, at the scale-2 size in the guide.
  await page.getByRole('button', { name: 'Print PDF' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', '600x800,600x800,600x800', { timeout: 30000 });
  await expect(page.locator('[data-status]')).toContainText('Print dialog requested.');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('[data-pdf-print-root]')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('pdf-viewer replay reflows at 320px and refuses a non-PDF with the published message', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads = watchUploads(page);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-viewer/');
  await pickExample(page);
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom]')).toHaveText('125%');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // A non-PDF named .pdf is refused as unreadable, not rendered blank.
  await page.goto('/pdf-tools/pdf-viewer/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await expect(page.locator('[data-error]')).toContainText('This file is not a readable PDF. Choose a valid PDF and try again.');
  await expect(page.locator('[data-sheet] canvas')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('pdf-viewer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-viewer/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-viewer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-viewer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pv-pages')).toHaveCount(0);
});
