import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, font });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pick(page: Page, button: string, files: Awaited<ReturnType<typeof sourcePdf>>[]) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  await picker.setFiles(files);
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

test('merge landing shows the packet order example, limits lookup, and fix-first steps', async ({ page }) => {
  await page.goto('/pdf-tools/merge-pdf/');
  await expect(page).toHaveTitle('Merge PDFs in the Order You Choose | Scribbleminds');
  await expect(page.getByRole('heading', { name: 'Merge PDFs', level: 1 })).toBeVisible();

  const stack = page.locator('.tool-marketing-stack');
  await expect(stack).toBeVisible();

  // Every declared guide section has a matching unique h2 target.
  for (const id of ['packet-order-title', 'merge-order-title', 'merge-limits-title', 'fix-file-first-title', 'faq-title']) {
    const heading = page.locator(`#${id}`);
    await expect(heading, id).toHaveCount(1);
    await expect(heading).toHaveAttribute('tabindex', '-1');
  }
  const nav = page.getByRole('navigation', { name: 'On this tool page' });
  for (const label of ['Packet order example', 'Merge in order', 'PDF-only scope and limits', 'Fix a file before merging']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }

  // Cover sheet + two-page report: move control, final order, exact download pages.
  await expect(page.getByRole('heading', { name: 'Put the cover sheet first' })).toBeVisible();
  await expect(page.getByText('Move cover.pdf up', { exact: false })).toBeVisible();
  await expect(page.getByText('cover.pdf moved to position 1', { exact: false })).toBeVisible();
  const pageOrder = page.locator('.page-order > li');
  await expect(pageOrder).toHaveCount(3);
  await expect(pageOrder.nth(0)).toContainText('Cover sheet — from cover.pdf');
  await expect(pageOrder.nth(1)).toContainText('Report page 1 — from report.pdf');
  await expect(pageOrder.nth(2)).toContainText('Report page 2 — from report.pdf');

  // Step-by-step merge instructions with the real controls and output name.
  for (const text of ['Choose PDFs', 'Move up', 'Move down', 'Merge PDFs', 'Download PDF', 'merged.pdf']) {
    await expect(stack.getByText(text, { exact: false }).first()).toBeVisible();
  }

  // PDF-only scope and the per-file / combined / page / output limits, with where to read them.
  for (const text of [
    'PDF files only',
    '20 MB',
    '2–12 PDFs',
    '50 MB',
    '100 pages across all files',
    '80 MB',
    '2 files · 3 of 100 pages',
    'Choose a PDF no larger than 20 MB.',
    'The output exceeds 80 MB. Try fewer pages or smaller files.',
  ]) {
    await expect(stack.getByText(text, { exact: false }).first()).toBeVisible();
  }

  // Unlock or convert before merging, with the real destination tools.
  await expect(page.getByRole('heading', { name: 'Fix a file that will not go in, before merging' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unlock PDF' })).toHaveAttribute('href', '/pdf-tools/unlock-pdf/');
  await expect(page.getByRole('link', { name: 'Images to PDF' })).toHaveAttribute('href', '/pdf-tools/images-to-pdf/');
  await expect(page.getByRole('link', { name: 'Word to PDF' })).toHaveAttribute('href', '/pdf-tools/word-to-pdf/');
  await expect(page.getByRole('link', { name: 'Reorder PDF Pages' })).toHaveAttribute('href', '/pdf-tools/organize-pdf/');

  // FAQs still come from the tool metadata (parity with the page structured data).
  await expect(page.getByRole('heading', { name: /Merge PDFs FAQs/ })).toBeVisible();
  await expect(page.locator('.faq-item')).toHaveCount(5);
});

test('synthetic packet merges in moved order into merged.pdf', async ({ page }) => {
  await page.goto('/pdf-tools/merge-pdf/');
  await pick(page, 'Choose PDFs', [
    await sourcePdf('report.pdf', ['Report page 1', 'Report page 2']),
    await sourcePdf('cover.pdf', ['Cover sheet']),
  ]);

  const list = page.getByRole('list', { name: 'File order' });
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(list.locator('[data-merge-caption]').first()).toContainText(/report\.pdf.*2 pages/);
  await expect(page.locator('[data-status]')).toContainText('2 files · 3 of 100 pages');

  await page.getByRole('button', { name: 'Move cover.pdf up' }).click();
  await expect(list.locator('[data-merge-caption]').first()).toContainText(/cover\.pdf.*1 page(?!s)/);
  await expect(list.locator('[data-merge-caption]').nth(1)).toContainText(/report\.pdf.*2 pages/);
  await expect(page.locator('[data-status]')).toContainText('cover.pdf moved to position 1.');

  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('merged.pdf');
  expect(await readTexts(result.bytes)).toEqual(['Cover sheet', 'Report page 1', 'Report page 2']);
});

for (const width of [320, 768, 1440]) {
  test(`merge landing has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/merge-pdf/');

    await expect(page.locator('#packet-order-title')).toBeVisible();
    await expect(page.locator('.file-stack > li')).toHaveCount(4);
    await expect(page.locator('.page-order > li')).toHaveCount(3);
    await expect(page.locator('.merge-limit-list > div')).toHaveCount(5);
    for (const id of ['packet-order-title', 'merge-order-title', 'merge-limits-title', 'fix-file-first-title']) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
}
