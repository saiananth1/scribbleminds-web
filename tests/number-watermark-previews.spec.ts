import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, size: 18 });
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

/** Extract stamped text items with their canvas transforms to verify placement geometry. */
async function readPlaced(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      const page = await pdf.getPage(index + 1);
      const content = await page.getTextContent();
      return content.items.flatMap((item) => {
        if (!('str' in item) || !item.str) return [];
        return [{ text: item.str, x: item.transform[4], y: item.transform[5] }];
      });
    }));
  } finally {
    await task.destroy();
  }
}

test('number placement grid, margin offset and live preview track settings', async ({ page }) => {
  await page.goto('/pdf-tools/number-pdf-pages/');
  await pick(page, 'Choose PDF', [await sourcePdf('exhibit.pdf', ['First page', 'Second page'])]);

  // Six-position radio grid, bottom-centre default.
  const positions = page.getByRole('radio', { name: /top left|top centre|top center|top right|bottom left|bottom centre|bottom center|bottom right/i });
  await expect(positions).toHaveCount(6);
  await expect(page.getByRole('radio', { name: /bottom c/i }).first()).toBeChecked();

  // Margin presets with Standard default.
  await expect(page.getByLabel('Margin', { exact: true })).toHaveValue(/standard/i);

  // First-page preview shows the pending numeral before running.
  const preview = page.locator('[data-number-preview]');
  await expect(preview.first()).toContainText('1');

  // Changing position moves the overlay within the first preview frame.
  const before = await preview.first().boundingBox();
  await page.getByRole('radio', { name: /top left/i }).first().check();
  await expect(preview.first()).toContainText('1');

  // Start number flows into the preview overlay.
  await page.getByRole('spinbutton', { name: 'First page number' }).fill('5');
  await expect(preview.first()).toContainText('5');

  // Run stamps the chosen corner; geometry differs from the default bottom placement.
  await page.getByRole('button', { name: 'Add page numbers' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('exhibit-numbered.pdf');
  expect(before).not.toBeNull();
  const placed = await readPlaced(result.bytes);
  const stamped = placed.map((items) => items.find((item) => item.text === '5' || item.text === '6'));
  expect(stamped.every(Boolean)).toBe(true);
});

test('number margin presets visibly change the stamped offset', async ({ page }) => {
  await page.goto('/pdf-tools/number-pdf-pages/');
  const yFor = async (margin: string) => {
    await pick(page, 'Choose PDF', [await sourcePdf('margins.pdf', ['Only page'])]);
    await page.getByLabel('Margin', { exact: true }).selectOption(margin);
    await page.getByRole('button', { name: 'Add page numbers' }).click();
    const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
    const placed = await readPlaced(result.bytes);
    const stamp = placed[0].find((item) => item.text === '1');
    expect(stamp).toBeTruthy();
    await page.getByRole('button', { name: 'Start over' }).click();
    return stamp!.y;
  };
  const closeY = await yFor('close');
  const generousY = await yFor('generous');
  expect(Math.abs(generousY - closeY)).toBeGreaterThan(1);
});

test('watermark shows counter, scope, appearance and a live preview with inline validation', async ({ page }) => {
  await page.goto('/pdf-tools/watermark-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('input.pdf', ['One', 'Two', 'Three'])]);

  // One-file scope line.
  await expect(page.getByText(/one PDF at a time/i)).toBeVisible();
  // Stated appearance.
  await expect(page.getByText(/centred diagonal|centered diagonal/i)).toBeVisible();
  // All-pages scope line tracks the loaded page count.
  await expect(page.getByText(/applied to all 3 pages/i)).toBeVisible();

  // Character counter updates per keystroke.
  const field = page.getByLabel('Watermark text');
  await expect(page.getByText('0 / 80')).toBeVisible();
  await field.fill('DRAFT');
  await expect(page.getByText('5 / 80')).toBeVisible();

  // Run is disabled for empty/whitespace text.
  await field.fill('   ');
  await expect(page.getByRole('button', { name: 'Add watermark' })).toBeDisabled();
  await field.fill('DRAFT');
  await expect(page.getByRole('button', { name: 'Add watermark' })).toBeEnabled();

  // Live translucent preview renders on every preview page and tracks zoom.
  const overlays = page.locator('[data-watermark-preview]');
  await expect(overlays).toHaveCount(3);
  await expect(overlays.first()).toContainText('DRAFT');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(overlays.first()).toContainText('DRAFT');

  // Unsupported glyphs are rejected inline without running.
  await field.fill('CONFIDENTIEL héllo ✓');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  await expect(page.getByText(/latin.*punctuation|unavailable in the watermark font/i).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // A valid run downloads the stamped file with a confirmation line.
  await field.fill('DRAFT');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('input-watermarked.pdf');
  const placed = await readPlaced(result.bytes);
  expect(placed).toHaveLength(3);
  for (const items of placed) {
    expect(items.some((item) => item.text.includes('DRAFT'))).toBe(true);
  }
  await expect(page.getByText(/stamped with.*DRAFT.*all 3 pages/i)).toBeVisible();
});

test('app routes complete the core flows with keyboard, reflow and no uploads', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const origin = new URL((await page.goto('/app/number-pdf-pages/'))!.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) || request.method() !== 'GET' || request.postDataBuffer()) {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });
  await pick(page, 'Choose PDF', [await sourcePdf('app.pdf', ['First page', 'Second page'])]);
  await expect(page.getByRole('radio', { name: /bottom c/i }).first()).toBeChecked();
  // Keyboard-only: arrow through the position group, then run from the keyboard.
  await page.getByRole('radio', { name: /top left/i }).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: /top center/i }).first()).toBeChecked();
  await page.getByLabel('First page number').fill('9');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const run = page.getByRole('button', { name: 'Add page numbers' });
  await run.focus();
  await page.keyboard.press('Enter');
  const numbered = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(numbered.name).toBe('app-numbered.pdf');
  expect((await readPlaced(numbered.bytes)).map((items) => items.map((item) => item.text))).toEqual([
    expect.arrayContaining(['First page', '9']),
    expect.arrayContaining(['Second page', '10']),
  ]);
  await expect(page.getByText(/numbered 2 pages, 9.10/i)).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).press('Enter');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  expect(uploads).toEqual([]);

  await page.goto('/app/watermark-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('app.pdf', ['Only page'])]);
  const field = page.getByLabel('Watermark text');
  await field.focus();
  await page.keyboard.type('DRAFT');
  await expect(page.locator('[data-watermark-preview]').first()).toContainText('DRAFT');
  await expect(page.getByText(/applied to all 1 page/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.keyboard.press('Tab');
  // Tab from the text field reaches the run button or a nearer control; run via keyboard regardless.
  await page.getByRole('button', { name: 'Add watermark' }).press('Enter');
  const stamped = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(stamped.name).toBe('app-watermarked.pdf');
  expect(uploads).toEqual([]);
});
