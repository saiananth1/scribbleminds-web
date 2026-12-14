import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Synthetic 2-page fixture, replayed through the real public controls.
// Page 1 heading sits at x=60, y=760 (20 pt) on a 595 x 842 pt page.
async function fixturePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
}

async function pickPdf(page: Page, bytes: Uint8Array) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function placeAt(page: Page, fx: number, fy: number) {
  const before = await page.locator('[data-edit-object]').count();
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
  await expect(page.locator('[data-edit-object]')).toHaveCount(before + 1);
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const content = await (await document.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' | '));
    }
    const ops = await (await document.getPage(1)).getOperatorList();
    const byCode = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));
    return {
      pages: document.numPages,
      text: pages,
      paints: ops.fnArray.flatMap((fn: number, index: number) =>
        byCode.get(fn) === 'constructPath' && Array.isArray(ops.argsArray[index]) ? [ops.argsArray[index][0] as number] : []),
    };
  } finally {
    await task.destroy();
  }
}

test('edit-pdf browser export evidence: cover does not remove covered text', async ({ page }) => {
  test.setTimeout(120_000);
  const input = await fixturePdf();
  await page.goto('/pdf-tools/edit-pdf/');
  await pickPdf(page, input);
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  // 1. Adding new content: a text box on an open part of page 1.
  await page.getByLabel('Text to add').fill('Approved by Dana');
  await placeAt(page, 0.1, 0.35);
  const addedPosition = await page.locator('[data-edit-position]').textContent();

  // 2. Covering/retyping: cover over the heading, resized with '+' three times.
  await page.getByLabel('Cover box', { exact: true }).check();
  await placeAt(page, 0.1, 0.07);
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  const coverChip = page.locator('[data-edit-object]').last();
  const coverPosition = await page.locator('[data-edit-position]').textContent();
  const coverSize = await coverChip.evaluate((node) => (node as HTMLElement).dataset.size ?? '');

  // Replacement text is placed on an open spot first (clicking the placed
  // cover would select it), then moved up onto the cover with Shift+ArrowUp.
  await page.getByLabel('Text box', { exact: true }).check();
  await page.getByLabel('Text to add').fill('Corrected heading');
  await placeAt(page, 0.1, 0.2);
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  const correctedPosition = await page.locator('[data-edit-position]').textContent();
  const correctedSize = await page.locator('[data-edit-object]').last()
    .evaluate((node) => (node as HTMLElement).dataset.size ?? '');

  await expect(page.locator('[data-objects]')).toContainText('Text box 1');
  await expect(page.locator('[data-objects]')).toContainText('Cover box 2');
  await expect(page.locator('[data-objects]')).toContainText('Text box 3');

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const downloadLink = page.getByRole('link', { name: /Download PDF/ });
  await expect(downloadLink).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  const edited = await readFile((await download.path())!);
  const extracted = await readText(new Uint8Array(edited));

  const browserVersion = page.context().browser()?.version() ?? 'unknown';
  console.log(JSON.stringify({
    browserVersion,
    fixture: 'report.pdf, 595 x 842 pt, 2 pages',
    inputBytes: input.length,
    suggestedFilename: download.suggestedFilename(),
    outputBytes: edited.length,
    addedPosition,
    coverPosition,
    coverSize,
    correctedPosition,
    correctedSize,
    extractedPage1: extracted.text[0],
    extractedPage2: extracted.text[1],
    pageCount: extracted.pages,
    hasFill: extracted.paints.includes(OPS.fill),
  }));

  expect(download.suggestedFilename()).toBe('report-edited.pdf');
  expect(extracted.pages).toBe(2);
  expect(extracted.text[0]).toContain('Original report line one');
  expect(extracted.text[0]).toContain('Corrected heading');
  expect(extracted.text[0]).toContain('Approved by Dana');
  expect(extracted.text[1]).toContain('Second page appendix');
  expect(extracted.paints).toContain(OPS.fill);
});

test('edit-pdf landing distinguishes adding, covering/retyping and redaction at 320px and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/edit-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  for (const [id, label] of [
    ['before-and-after', 'Before & after'],
    ['which-job', 'Adding, covering, redacting'],
    ['placing-and-moving', 'Placing & moving'],
    ['limits-and-checks', 'Limits & checks'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('navigation', { name: 'On this tool page' }).getByRole('link', { name: label })).toBeVisible();
  }

  const sample = page.locator('.ep-sample');
  await expect(sample).toBeVisible();
  await expect(sample).toContainText('Original report line one');
  await expect(sample).toContainText('Corrected heading');
  await expect(sample).toContainText('Approved by Dana');
  await expect(sample).toContainText('still in the file');
  await expect(page.locator('[aria-labelledby="before-and-after"]')).toContainText('Redact PDF');

  // Existing worked example and comparison from definition copy stay visible.
  const example = page.getByRole('region', { name: 'Correct a heading with a cover box and new text' });
  await expect(example.locator('pre').first()).toContainText('Original report line one');
  await expect(example.locator('pre').last()).toContainText('Still in the file: “Original report line one”');
  await expect(page.locator('.tool-comparison table')).toContainText('Cover boxes do not do this');
  await expect(page.locator('.tool-limitations')).toContainText('saved file up to 80 MB');
  await expect(page.locator('.howto-steps')).toContainText('clicking the placed cover selects it instead of placing a new item');

  // Real public controls are named, with their limits.
  await expect(page.locator('main')).toContainText('Item to place');
  await expect(page.locator('main')).toContainText('Shift');
  await expect(page.locator('main')).toContainText('200 characters');

  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/edit-pdf/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator('.ep-sample')).toBeVisible();
  }
});
