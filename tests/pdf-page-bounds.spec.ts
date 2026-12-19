import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { degrees, PDFDocument } from 'pdf-lib';
import { getDocument, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function openTool(page: Page, slug: string, mixed = false) {
  const source = await PDFDocument.create();
  source.addPage([612, 792]);
  if (mixed) {
    for (const rotation of [90, 180, 270]) {
      const sheet = source.addPage([400, 600]);
      sheet.setCropBox(50, 100, 90, 390);
      sheet.setRotation(degrees(rotation));
    }
  }
  await page.goto(`/app/${slug}/`);
  const file = { name: 'bounds.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) };
  if (await page.locator('[data-wb-file]').count()) {
    await page.locator('[data-wb-file]').setInputFiles(file);
  } else {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
    await (await chooser).setFiles(file);
  }
}

async function insidePaper(items: Locator, count: number) {
  await expect(items).toHaveCount(count);
  for (const item of await items.all()) {
    await expect(item).toBeVisible();
    const spill = await item.evaluate(el => {
      const paper = el.closest('figure, [data-sheet]')!.querySelector('canvas')!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return Math.max(paper.left - box.left, paper.top - box.top, box.right - paper.right, box.bottom - paper.bottom);
    });
    expect(spill).toBeLessThanOrEqual(0.5);
  }
}

async function checkDownload(page: Page, count: number, expected: (index: number) => string | string[]) {
  const pending = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download .*pdf/i }).first().click();
  const data = new Uint8Array(await readFile(await (await pending).path()!));
  const task = getDocument({ data, useSystemFonts: true });
  try {
    const doc = await task.promise;
    expect(doc.numPages).toBe(count);
    for (let i = 0; i < count; i++) {
      const sheet = await doc.getPage(i + 1);
      const view = sheet.getViewport({ scale: 1 });
      let content = '';
      for (const item of (await sheet.getTextContent()).items) {
        if (!('str' in item) || !item.str) continue;
        content += item.str;
        const [a,b,c,d,x,y] = Util.transform(view.transform, item.transform);
        const size = Math.hypot(a, b);
        for (const end of [0, item.width / size]) {
          for (const h of [-0.22, 0.8]) {
            const u = x + a * end + c * h;
            const v = y + b * end + d * h;
            expect(Math.min(u, v, view.width - u, view.height - v), item.str).toBeGreaterThanOrEqual(-0.1);
          }
        }
      }
      for (const label of [expected(i)].flat()) {
        expect(content.replace(/\s/g, '')).toContain(label.replace(/\s/g, ''));
      }
    }
  } finally {
    await task.destroy();
  }
}

test('watermarks fit each actual canvas and saved page through zoom, resize and wide text', async ({ page }) => {
  await openTool(page, 'watermark-pdf', true);
  const field = page.getByLabel('Watermark text');
  const marks = page.locator('[data-watermark-preview] > *');
  for (const value of ['Hellosdsddssdsfa', 'W'.repeat(80), 'i', 'W'.repeat(80)]) {
    await field.fill(value);
    await expect(marks.first()).toHaveText(value);
    await insidePaper(marks, 4);
  }
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  await page.setViewportSize({ width: 320, height: 700 });
  await insidePaper(marks, 4);
  await page.getByRole('button', { name: 'Add watermark' }).click();
  await checkDownload(page, 4, () => 'W'.repeat(80));
});

test('page numbers stay within the paper in every corner', async ({ page }) => {
  await openTool(page, 'number-pdf-pages', true);
  await page.getByLabel('First page number').fill('999999');
  for (const side of ['top-left', 'bottom-left', 'top-right', 'bottom-right']) {
    await page.locator(`input[name="position"][value="${side}"]`).check();
    await insidePaper(page.locator('[data-number-preview]'), 4);
  }
  await page.getByRole('button', { name: 'Add page numbers' }).click();
  await checkDownload(page, 4, i => String(999999 + i));
});

for (const [slug, selector, text] of [
  ['sign-pdf', '[data-sig-chip]', 'Amelia Reyes'],
  ['edit-pdf', '[data-edit-object]', 'W'.repeat(60)],
  ['pdf-annotator', '[data-annotation]', 'W'.repeat(90)],
]) {
  test(`${slug} keeps the full item inside the bottom-right corner`, async ({ page }) => {
    await openTool(page, slug);
    await expect(page.locator('[data-sheet] canvas')).toBeVisible({ timeout: 15000 });
    if (slug === 'sign-pdf') await page.getByLabel('Full name', { exact: true }).fill(text);
    if (slug === 'edit-pdf') await page.locator('[data-text]').fill(text);
    if (slug === 'pdf-annotator') {
      await page.locator('input[data-kind][value="note"]').check();
      await page.locator('[data-note]').fill(text);
    }
    const overlay = page.locator('[data-overlay]');
    const box = (await overlay.boundingBox())!;
    await overlay.click({ position: { x: box.width - 3, y: box.height - 3 } });
    await insidePaper(page.locator(selector), 1);
    await page.locator(selector).press('Shift+ArrowRight');
    await insidePaper(page.locator(selector), 1);
    await page.locator('[data-sign], [data-save]').click();
    await checkDownload(page, 1, () => text);
  });
}

for (const [slug, length] of [['pdf-bates', 32], ['pdf-header-footer', 64], ['pdf-add-date', 32]] as const) {
  test(`${slug} fits full labels on cropped and rotated pages`, async ({ page }) => {
    await openTool(page, slug, true);
    const text = 'W'.repeat(length);
    await page.locator('input[name="text"][data-wb-field]').fill(text);
    const footer = 'M'.repeat(64);
    if (slug === 'pdf-header-footer') {
      await page.getByRole('textbox', { name: 'Footer', exact: true }).fill(footer);
      const stamps = page.locator('[data-header-stamp-preview] text');
      const footers = page.locator('[data-footer-stamp-preview] text');
      await expect(stamps).toHaveText(Array(4).fill(text));
      await expect(footers).toHaveText(Array(4).fill(footer));
      await insidePaper(stamps, 4);
      await insidePaper(footers, 4);
    }
    await page.locator('[data-wb-run]').click();
    await checkDownload(page, 4, i => {
      if (slug === 'pdf-header-footer') return [text, footer];
      return slug === 'pdf-bates' ? text + '-0000' + (i + 1) : text;
    });
  });
}

test('Markdown wraps wide unbroken text inside the sheet', async ({ page }) => {
  await page.goto('/app/markdown-to-pdf/');
  const text = 'W'.repeat(80);
  await page.getByLabel('Markdown source').fill('# ' + text);
  await page.locator('[data-wb-run]').click();
  await checkDownload(page, 1, () => text);
});

test('rapid zoom replaces all pages once and keeps stamps tied to the correct sheet', async ({ page }) => {
  const source = await PDFDocument.create();
  for (let i = 0; i < 31; i++) source.addPage([100, 120]);
  await page.goto('/app/number-pdf-pages/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await chooser).setFiles({ name: 'many.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
  const numbers = page.locator('[data-number-preview]');
  await expect(numbers).toHaveCount(31, { timeout: 15000 });
  await page.locator('[data-zoom-in]').evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
    button.click();
  });
  await expect(page.locator('[data-zoom-label]')).toHaveText('200%');
  await expect(numbers).toHaveText(Array.from({ length: 31 }, (_, index) => String(index + 1)));
  await expect(page.locator('.preview-page canvas').last()).toHaveAttribute('width', '400');
});

for (const [slug, selector] of [['edit-pdf', '[data-edit-object]'], ['pdf-annotator', '[data-annotation]']]) {
  test(`${slug} keeps a dragged and resized rectangle on the sheet`, async ({ page }) => {
    await openTool(page, slug);
    await expect(page.locator('[data-sheet] canvas')).toBeVisible({ timeout: 15000 });
    if (await page.locator('details[data-shapes]').count()) {
      await page.locator('details[data-shapes] summary').click();
    }
    await page.locator('input[data-kind][value="rect"]').check();
    const overlay = page.locator('[data-overlay]');
    await overlay.press('Enter');
    const item = page.locator(selector);
    await item.scrollIntoViewIfNeeded();
    const box = (await item.boundingBox())!;
    const sheet = (await overlay.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(sheet.x + sheet.width + 50, sheet.y + sheet.height + 50, { steps: 6 });
    await page.mouse.up();
    await insidePaper(item, 1);
    await item.press('=');
    await insidePaper(item, 1);
    await insidePaper(page.locator('[data-resize]'), 1);
    const fitted = (await item.boundingBox())!;
    const paper = (await overlay.boundingBox())!;
    expect(Math.abs(fitted.x + fitted.width - paper.x - paper.width)).toBeLessThan(1);
    expect(Math.abs(fitted.y + fitted.height - paper.y - paper.height)).toBeLessThan(1);
  });
}
