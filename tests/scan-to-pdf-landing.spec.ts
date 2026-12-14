import { expect, test, type Page } from '@playwright/test';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

// Published examples: two generated synthetic test photos (NOT camera captures of real
// documents). The landing's page maths is the fixed-A4 branch of
// src/tools/pdf/image-pdf.ts (595.28 x 841.89 pt sheet, 18 pt inset) — the replay below
// measures the same sheet sizes through the real workspace controls.
const pagePhoto = fileURLToPath(new URL('../public/examples/scan-to-pdf/page-photo.jpg', import.meta.url));
const receiptPhoto = fileURLToPath(new URL('../public/examples/scan-to-pdf/receipt-photo.jpg', import.meta.url));

async function saveAndDownload(page: Page) {
  await page.getByRole('button', { name: 'Save scanned PDF', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download PDF scan.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('scan.pdf');
  return readFile((await download.path())!);
}

test('scan-to-pdf landing shows capture flow, A4 defaults, requirements and camera recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/scan-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/scan-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Scan to PDF', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['capture-flow', 'scan-steps', 'paper-defaults', 'file-requirements', 'if-camera-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Camera capture wiring in the real workspace: one-shot environment capture input.
  await expect(page.locator('input[data-camera]')).toHaveAttribute('capture', 'environment');
  await expect(page.locator('input[data-camera]')).toHaveAttribute('accept', 'image/*');
  await expect(page.getByRole('button', { name: 'Use camera', exact: true }).first()).toBeVisible();
  // Scan defaults preselected in PdfWorkspace.astro for mode="scan".
  await expect(page.locator('[data-paper]')).toHaveValue('a4');
  await expect(page.locator('[data-orientation]')).toHaveValue('portrait');
  await expect(page.locator('[data-fit-margin]')).toHaveValue('none');

  // Storyboard: the published test photos and the fitted-sheet maths from the probe.
  const board = page.locator('.sc-board');
  await expect(board.locator('img')).toHaveCount(4);
  await expect(board).toContainText('page-photo.jpg');
  await expect(board).toContainText('600 × 800 px');
  await expect(board).toContainText('595 × 842 pt');
  await expect(board).toContainText('559.28 × 745.71 pt');
  await expect(board).toContainText('receipt-photo.jpg');
  await expect(board).toContainText('800 × 400 px');
  await expect(board).toContainText('559.28 × 279.64 pt');
  await expect(board).toContainText('Synthetic test photo');
  await expect(board).toContainText('not a camera capture');
  await expect(page.locator('a[href="/examples/scan-to-pdf/page-photo.jpg"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/scan-to-pdf/receipt-photo.jpg"]')).toBeVisible();

  // The published files really are the JPEGs the captions describe.
  expect((await stat(pagePhoto)).size).toBe(23829);
  expect((await stat(receiptPhoto)).size).toBe(16862);
  await expect(sharp(await readFile(pagePhoto)).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 600, height: 800 });
  await expect(sharp(await readFile(receiptPhoto)).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 800, height: 400 });

  // Steps quote the real controls; defaults and requirements carry the verified caps.
  const steps = page.locator('.sc-steps');
  await expect(steps).toContainText('Use camera');
  await expect(steps).toContainText('Choose images');
  await expect(steps).toContainText('Rotate right');
  await expect(steps).toContainText('Save scanned PDF');
  await expect(steps).toContainText('scan.pdf');
  await expect(page.locator('section[aria-labelledby="paper-defaults"]')).toContainText('Margins only pad Fit pages');
  await expect(page.locator('section[aria-labelledby="paper-defaults"]')).toContainText('18 pt');
  await expect(page.locator('section[aria-labelledby="paper-defaults"]')).toContainText('No edge correction, deskew or OCR');
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('1–30 still JPEG or PNG');
  await expect(requirements).toContainText('10 MB');
  await expect(requirements).toContainText('50 MB');
  await expect(requirements).toContainText('24 megapixels');
  await expect(requirements).toContainText('8,192 px');
  await expect(requirements).toContainText('2,400 px');
  await expect(requirements).toContainText('5 megapixels');
  await expect(requirements).toContainText('80 MB');
  await expect(requirements.locator('a[href="/pdf-tools/images-to-pdf/"]')).toBeVisible();

  // Recovery names the workspace's verbatim camera and HEIC messages.
  const failures = page.locator('section[aria-labelledby="if-camera-fails"]');
  await expect(failures).toContainText('No photo was added. If the camera did not open, take a JPEG photo in your camera app and add it with Choose images.');
  await expect(failures).toContainText('Export HEIC photos as JPEG first');
  await expect(failures.locator('a[href="/image-tools/heic-to-jpg/"]')).toBeVisible();

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  const summaries = await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim()));
  expect(faqNode.mainEntity).toHaveLength(summaries.length);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(summaries);
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('scan-to-pdf worked example replays through the photo fallback: two photos become two A4 scan.pdf pages, HEIC refused', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  await page.goto('/pdf-tools/scan-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  // Camera-unavailable guidance (ticket-12 pattern): arming the capture input and
  // cancelling with no pages added announces the verbatim fallback message.
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-pdf-workspace]');
    root?.setAttribute('data-camera-armed', 'true');
    root?.querySelector<HTMLInputElement>('[data-camera]')?.dispatchEvent(new Event('cancel'));
  });
  await expect(page.locator('[data-error]')).toHaveText(
    'No photo was added. If the camera did not open, take a JPEG photo in your camera app and add it with Choose images.',
  );

  // Photo fallback path: the two published test photos, in storyboard order.
  await page.locator('input[data-picker]').setInputFiles([pagePhoto, receiptPhoto]);
  await expect(page.locator('[data-status]')).toContainText('2 images selected');
  await expect(page.locator('[data-paper]')).toHaveValue('a4');
  await expect(page.locator('[data-orientation]')).toHaveValue('portrait');
  await expect(page.locator('[data-fit-margin]')).toHaveValue('none');

  const bytes = await saveAndDownload(page);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())])).toEqual([[595, 842], [595, 842]]);

  // Scan continue targets after saving (scanContinueTargets in continue-links.ts).
  const cont = page.locator('.pdf-result-continue');
  await expect(cont).toContainText('Make searchable (OCR)');
  await expect(cont.getByRole('link', { name: 'Make searchable (OCR)' })).toHaveAttribute('href', /\/pdf-tools\/pdf-ocr\/$/);
  await expect(cont).toContainText('Crop borders');
  await expect(cont).toContainText('Compress PDF');

  // An HEIC photo is refused by the admitted scan formats, with the published message.
  await page.goto('/pdf-tools/scan-to-pdf/');
  await page.locator('input[data-picker]').setInputFiles({
    name: 'phone.heic',
    mimeType: 'image/heic',
    buffer: Buffer.from('not really heic, just rejected by name'),
  });
  await expect(page.locator('[data-error]')).toHaveText(
    'phone.heic must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first.',
  );
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('scan-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/scan-to-pdf/');
    await expect(page.locator('.sc-board')).toBeVisible();
    await expect(page.locator('.sc-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for scan-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/scan-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sc-board')).toHaveCount(0);
});
