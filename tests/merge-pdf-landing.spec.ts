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

test('merge landing shows ordering instructions, limits lookup, and fix-first steps', async ({ page }) => {
  await page.goto('/pdf-tools/merge-pdf/');
  await expect(page).toHaveTitle('Merge PDFs in the Order You Choose | Scribbleminds');
  await expect(page.getByRole('heading', { name: 'Merge PDFs', level: 1 })).toBeVisible();

  const stack = page.locator('.tool-marketing-stack');
  await expect(stack).toBeVisible();

  // Every declared guide section has a matching unique h2 target.
  for (const id of ['instructions-title', 'merge-limits-title', 'faq-title']) {
    const heading = page.locator(`#${id}`);
    await expect(heading, id).toHaveCount(1);
    await expect(heading).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-section-links')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);

  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);

  // Step-by-step merge instructions with the real controls and output name.
  for (const text of ['Choose PDFs', 'Move up', 'Move down', 'Merge PDFs', 'Download PDF', 'merged.pdf']) {
    await expect(stack.getByText(text, { exact: false }).first()).toBeVisible();
  }

  for (const text of ['20 MB', '2–12 unlocked PDFs', '50 MB', '100 pages']) {
    await expect(stack.locator('.guide-tip')).toContainText(text);
  }
  await expect(stack.locator('.landing-related a')).toHaveCount(3);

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

    await expect(page.locator('#instructions-title')).toBeVisible();
    await expect(page.locator('#merge-limits-title')).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
}
