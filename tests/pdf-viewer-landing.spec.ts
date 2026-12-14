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
const examplePdf = fileURLToPath(new URL('../public/examples/pdf-viewer/three-page-review.pdf', import.meta.url));
const examplePages = [1, 2, 3].map((n) =>
  fileURLToPath(new URL(`../public/examples/pdf-viewer/page-${n}.png`, import.meta.url)),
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

test('pdf-viewer landing shows the worked example, controls, printing limits and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads = watchUploads(page);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-viewer/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-viewer\/$/);
  await expect(page.getByRole('heading', { name: 'PDF Viewer', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['pv-worked-example', 'pv-controls', 'pv-long-documents', 'pv-printing', 'pv-file-requirements', 'pv-if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: three scale-2 page renders, one per page, correctly sized and coloured.
  const pages = page.locator('.pv-pages');
  await expect(pages.locator('img')).toHaveCount(3);
  for (const src of await pages.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')))) {
    expect(src).toMatch(/page-[123]\.png$/);
  }
  await expect(pages).toContainText('Page 1 of 3');
  await expect(pages).toContainText('Page 2 of 3');
  await expect(pages).toContainText('Page 3 of 3');
  await expect(page.locator('a[href="/examples/pdf-viewer/three-page-review.pdf"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/pdf-viewer/three-page-review.pdf"]')).toContainText('Download the example PDF');

  for (const [index, path] of examplePages.entries()) {
    const png = await readFile(path);
    await expect(sharp(png).metadata()).resolves.toMatchObject({ format: 'png', width: 600, height: 800 });
    // Centre of each page's heading band: red, green and blue in page order.
    expect(await pixel(png, 300, 96)).toEqual(bandColours[index]);
  }

  // The published PDF beside the renders really is the 3-page, 300 x 400 pt file described.
  const pdfBytes = await readFile(examplePdf);
  expect(pdfBytes.length).toBe(1981);
  const task = getDocument({ data: new Uint8Array(pdfBytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    expect(doc.numPages).toBe(3);
    const headings: string[] = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const pdfPage = await doc.getPage(n);
      expect(pdfPage.getViewport({ scale: 1 })).toMatchObject({ width: 300, height: 400 });
      const text = await pdfPage.getTextContent();
      headings.push(text.items.flatMap((item) => ('str' in item && item.str ? [item.str] : []))[0] ?? '');
      pdfPage.cleanup();
    }
    expect(headings).toEqual(['Page 1 - Cover', 'Page 2 - Invoice lines', 'Page 3 - Notes']);
  } finally {
    await task.destroy();
  }

  // Controls quote the real toolbar: 25-point zoom steps over 50-500%, page field, fit behaviour.
  const controls = page.locator('section[aria-labelledby="pv-controls"]');
  await expect(controls).toContainText('Previous page');
  await expect(controls).toContainText('Next page');
  await expect(controls).toContainText('25 percentage points');
  await expect(controls).toContainText('50% up to 500%');
  await expect(controls).toContainText('Fit width');
  await expect(controls).toContainText('760 px');
  await expect(controls).toContainText('125%');

  // Long-document and requirement facts carry the verified caps.
  await expect(page.locator('section[aria-labelledby="pv-long-documents"]')).toContainText('100 pages');
  const requirements = page.locator('section[aria-labelledby="pv-file-requirements"]');
  await expect(requirements).toContainText('20 MB');
  await expect(requirements).toContainText('100 pages');
  await expect(requirements).toContainText('24 megapixels');
  await expect(requirements).toContainText('cannot be selected or copied');

  // Printing: complete document as page images, 30-page refusal, original-download path.
  const printing = page.locator('section[aria-labelledby="pv-printing"]');
  await expect(printing).toContainText('every page of the loaded document');
  await expect(printing).toContainText('30 pages');
  await expect(printing).toContainText('Download original PDF');
  await expect(printing.locator('a[href="/pdf-tools/split-pdf/"]')).toBeVisible();

  // Recovery names the literal refusal messages and the unlock-first path.
  const failures = page.locator('section[aria-labelledby="pv-if-it-fails"]');
  await expect(failures).toContainText('This PDF is encrypted. Choose an unlocked copy and try again.');
  await expect(failures).toContainText('Browser printing supports up to 30 pages.');
  await expect(failures).toContainText('no more than 100 pages');
  await expect(page.locator('section[aria-labelledby="pv-file-requirements"] a[href="/pdf-tools/unlock-pdf/"]')).toBeVisible();

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  const visibleQuestions = await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim()));
  expect(visibleQuestions.length).toBeGreaterThan(0);
  expect(faqNode.mainEntity).toHaveLength(visibleQuestions.length);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('pdf-viewer worked example replays through the real controls: navigate, jump, zoom, fit, print the complete document', async ({ page }) => {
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
    await expect(page.locator('.pv-pages')).toBeVisible();
    await expect(page.locator('.pv-pages img')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-viewer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-viewer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pv-pages')).toHaveCount(0);
});
