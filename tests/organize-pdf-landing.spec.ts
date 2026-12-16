import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Worked example from the Node probe (.scratch/organize-pdf-probe/probe.mjs):
// a synthetic 4-page PDF (240 × 360 pt, one Helvetica word per page) whose pages
// were copied with pdf-lib copyPages — the same approach as copyPdfPages in
// src/tools/pdf/edit-pdf.ts — in the order 4, 1, 2, 3. Probe sizes: 1,424 bytes
// before, 1,426 bytes after (+2). The landing quotes those probe numbers; the
// replay below drives the real browser tool and asserts page texts, not bytes.
const beforeOrder = ['Alpha', 'Beta', 'Appendix', 'Cover'];
const afterOrder = ['Cover', 'Alpha', 'Beta', 'Appendix'];

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, font, size: 14 });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pick(page: Page, file: Awaited<ReturnType<typeof sourcePdf>>) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles([file]);
}

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

async function readTexts(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      const page = await pdf.getPage(index + 1);
      const content = await page.getTextContent();
      return content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join('');
    }));
  } finally {
    await task.destroy();
  }
}

function watchUploads(page: Page) {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  return uploads;
}

const sectionIds = ['reorder-steps', 'file-requirements', 'check-the-download', 'if-it-fails'];

test('organize-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/organize-pdf/');
});

test('organize test fixture runs through the real controls: Cover moves to position 1 and the download reads back in the new order', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads = watchUploads(page);
  await page.goto('/pdf-tools/organize-pdf/');
  await pick(page, await sourcePdf('packet.pdf', beforeOrder));
  await expect(page.locator('[data-status]')).toContainText('packet.pdf · 4 pages');

  // One move up, then Reset order restores the original sequence before saving.
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await expect(page.locator('[data-status]')).toContainText('Page 4 moved to position 3.');
  await page.getByRole('button', { name: 'Reset pages to original order' }).click();
  await expect(page.locator('[data-status]')).toContainText('Page order reset to the original sequence.');

  // Cover (source page 4) to the front: three Move up presses, as the guide says.
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await expect(page.locator('[data-status]')).toContainText('Page 4 moved to position 1.');
  await expect(page.getByRole('button', { name: 'Move page 4 up' })).toBeDisabled();
  const list = page.locator('[data-list] > li');
  await expect(list.nth(0)).toContainText('Position 1 · Page 4');

  await page.getByRole('button', { name: /Save page order/ }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }).first());
  expect(result.name).toBe('packet-reordered.pdf');
  expect(await readTexts(result.bytes)).toEqual(afterOrder);
  expect(uploads).toEqual([]);
});

test('organize landing refuses a password-protected PDF with the published message and builds no page list', async ({ page }) => {
  await page.goto('/pdf-tools/organize-pdf/');
  const encrypted = await readFile(new URL('./fixtures/protected.pdf', import.meta.url));
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles([{ name: 'locked.pdf', mimeType: 'application/pdf', buffer: encrypted }]);
  await expect(page.getByRole('alert')).toHaveText('This PDF is password-protected. Unlock it first, then try again.');
  await expect(page.locator('[data-list] > li')).toHaveCount(0);
});

test('organize landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/organize-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for organize-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/organize-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.org-example')).toHaveCount(0);
});
