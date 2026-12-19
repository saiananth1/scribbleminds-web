import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import jpeg from 'jpeg-js';

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
}

function sampleJpeg() {
  const width = 48;
  const height = 32;
  const frame = Buffer.alloc(width * height * 4, 0xd5);
  return jpeg.encode({ data: frame, width, height }, 80).data;
}

async function pickPdf(page: Page, bytes: Uint8Array, name = 'report.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    return {
      pages: document.numPages,
      text: await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
        const content = await (await document.getPage(index + 1)).getTextContent();
        return content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
      })),
    };
  } finally {
    await task.destroy();
  }
}

async function inspectOperators(bytes: Uint8Array, pageNumber: number) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const ops = await (await document.getPage(pageNumber)).getOperatorList();
    const byCode = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));
    return {
      names: ops.fnArray.map((fn: number) => byCode.get(fn) ?? String(fn)),
      paints: ops.fnArray.flatMap((fn: number, index: number) =>
        byCode.get(fn) === 'constructPath' && Array.isArray(ops.argsArray[index]) ? [ops.argsArray[index][0] as number] : []),
    };
  } finally {
    await task.destroy();
  }
}

async function paintTypes(bytes: Uint8Array, pageNumber: number) {
  return (await inspectOperators(bytes, pageNumber)).paints;
}

async function placeAt(page: Page, fx = 0.2, fy = 0.2) {
  const before = await page.locator('[data-edit-object]').count();
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
  await expect(page.locator('[data-edit-object]')).toHaveCount(before + 1);
}

function placeCurrent(page: Page, x = 120, y = 140) {
  return placeAt(page, x / 600, y / 700);
}

test('a guest adds a text box and downloads an edited PDF with verifiable text', async ({ page }) => {
  await page.goto('/pdf-tools/edit-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  await page.getByLabel('Text to add').fill('Approved by Dana');
  await placeCurrent(page);
  await expect(page.locator('[data-edit-position]')).toContainText('page 1 of 2');
  await expect(page.locator('[data-objects]')).toContainText('Text box');

  // The overlay chip is the pre-download preview.
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const edited = await downloadPdf(page);
  const { pages, text } = await readText(edited);
  expect(pages).toBe(2);
  expect(text[0]).toContain('Approved by Dana');
  expect(text[0]).toContain('Original report line one');
  expect(text[1]).toContain('Second page appendix');
  expect(privateRequests).toEqual([]);
});

test('cover plus retype discloses its limits and the export keeps both layers honest', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/edit-pdf/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  // Honest disclosure: covers hide visually but do not delete text.
  await expect(page.locator('[data-workspace]').getByText('Cover boxes leave text searchable. Use Redact PDF to remove it.')).toBeVisible();

  await page.getByLabel('Cover box', { exact: true }).check();
  await placeAt(page, 0.2, 0.15);
  await page.getByLabel('Text box', { exact: true }).check();
  await page.getByLabel('Text to add').fill('Corrected heading');
  await placeAt(page, 0.6, 0.5);
  await expect(page.locator('[data-edit-object]')).toHaveCount(2);

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const edited = await downloadPdf(page);
  const { text } = await readText(edited);
  expect(text[0]).toContain('Corrected heading');
  // The cover only hides the original heading: its glyphs stay in the file.
  expect(text[0]).toContain('Original report line one');
  const paints = await paintTypes(edited, 1);
  expect(paints).toContain(OPS.fill);
});

test('image and shape inserts survive export with an announced preview', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/edit-pdf/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  await page.getByLabel('Image', { exact: true }).check();
  const imagePicker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose image', exact: true }).click();
  await (await imagePicker).setFiles({ name: 'stamp.jpg', mimeType: 'image/jpeg', buffer: sampleJpeg() });
  await placeAt(page, 0.2, 0.2);
  await expect(page.locator('[data-objects]')).toContainText('Image');

  await page.getByLabel('Rectangle', { exact: true }).check();
  await placeAt(page, 0.62, 0.55);
  await page.getByLabel('Line', { exact: true }).check();
  await placeAt(page, 0.62, 0.8);
  await expect(page.locator('[data-edit-object]')).toHaveCount(3);
  await expect(page.locator('[data-objects]')).toContainText('Rectangle');
  await expect(page.locator('[data-objects]')).toContainText('Line');

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const edited = await downloadPdf(page);
  const { pages } = await readText(edited);
  expect(pages).toBe(2);
  expect(Buffer.from(edited).toString('latin1')).toContain('/Image');
  const { names, paints } = await inspectOperators(edited, 1);
  expect(names).toContain('paintImageXObject');
  expect(paints).toContain(OPS.stroke);
});

test('keyboard-only editing moves, resizes, and deletes objects at 320px', async ({ page }) => {
  await page.goto('/pdf-tools/edit-pdf/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await page.getByLabel('Text to add').fill('Keyboard edit');
  // Keyboard placement: focus the overlay and press Enter to place at the page centre.
  await page.locator('[data-overlay]').focus();
  await page.keyboard.press('Enter');
  const chip = page.locator('[data-edit-object]');
  await expect(chip).toHaveCount(1);
  await chip.focus();
  const before = await chip.evaluate((node) => (node as HTMLElement).style.left);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const after = await chip.evaluate((node) => (node as HTMLElement).style.left);
  expect(after).not.toBe(before);
  await expect(page.locator('[data-edit-position]')).not.toBeEmpty();
  const sizeBefore = await chip.evaluate((node) => (node as HTMLElement).dataset.size ?? '');
  await page.keyboard.press('+');
  const sizeAfter = await chip.evaluate((node) => (node as HTMLElement).dataset.size ?? '');
  expect(sizeAfter).not.toBe(sizeBefore);
  await page.keyboard.press('Delete');
  await expect(chip).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 700 });
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
});

test('invalid inputs fail with guidance and nothing uploads', async ({ page }) => {
  await page.goto('/pdf-tools/edit-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.locator('[data-pick-error], [data-error]').first()).not.toBeEmpty();

  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  // Saving with no objects explains what to do.
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.locator('[data-error]')).toContainText('Add at least one');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Non-Latin text is flagged before saving.
  await page.getByLabel('Text to add').fill('Amelia 😀');
  await placeCurrent(page);
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.locator('[data-error]')).toContainText('Latin');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Non-image uploads are rejected with guidance.
  await page.getByLabel('Image', { exact: true }).check();
  const imagePicker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose image', exact: true }).click();
  await (await imagePicker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.locator('[data-error]')).toContainText('PNG or JPEG');
  expect(privateRequests).toEqual([]);
});

test('public landing renders distinct SEO metadata, cover box warning and FAQs at 320px', async ({ page }) => {
  const uploads: string[] = [];
  await page.goto('/pdf-tools/edit-pdf/');
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || url.origin !== origin || request.postDataBuffer()) {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });

  await expect(page).toHaveTitle('Edit PDF — Add Text, Images, Covers & Shapes | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Add text, images, rectangles and lines to an unlocked PDF.*Cover old wording/s,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/edit-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Add text and images to a PDF', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.locator('.trust-list')).toHaveCount(0);

  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);

  const note = page.locator('.guide-tip');
  await expect(note).toContainText('searchable or selectable underneath');
  await expect(note).toContainText('Redact PDF');
  await expect(page.locator('.howto-steps')).toContainText('Cover box');
  await expect(page.locator('.howto-steps')).toContainText('Save PDF');

  // Visible FAQs and structured data align 1:1 without ratings.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [appNode, faqNode] = jsonLd['@graph'];
  expect(appNode).toMatchObject({
    '@type': 'WebApplication',
    name: 'Add text and images to a PDF',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0 },
  });
  expect(appNode).not.toHaveProperty('aggregateRating');
  expect(appNode).not.toHaveProperty('review');
  expect(faqNode['@type']).toBe('FAQPage');
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  await page.setViewportSize({ width: 320, height: 568 });
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
  expect(uploads).toEqual([]);
});

test('app workspace for edit-pdf stays noindex and preserves its short title', async ({ page }) => {
  await page.goto('/app/edit-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('main h1')).toHaveText('Edit PDF');
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('a guest completes the app edit flow with placement and download', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/app/edit-pdf/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await page.getByLabel('Text to add').fill('App approval');
  await placeCurrent(page);
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const edited = await downloadPdf(page);
  const { text } = await readText(edited);
  expect(text.join(' ')).toContain('App approval');
});

test('clicking the page with an empty text box opens inline editing and keeps the resize grip clear of text', async ({ page }) => {
  await page.goto('/app/edit-pdf/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  // Leave "Text to add" empty and click the preview directly to place & type.
  const overlayBox = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: overlayBox.width * 0.25, y: overlayBox.height * 0.3 } });
  const inline = page.locator('.edit-inline-input');
  await expect(inline).toBeVisible();
  await expect(inline).toBeFocused();
  await inline.fill('Direct typed note');
  await inline.press('Enter');
  await expect(page.getByLabel('Text to add')).toHaveValue('Direct typed note');

  // Verify the resize handle preserves a 44x44 touch target while keeping its visible grip clear of the text box.
  const chip = page.locator('[data-edit-object]').first();
  const handle = page.locator('[data-resize]');
  const grip = handle.locator('.edit-resize-grip');
  const [chipBox, handleBox, gripBox] = await Promise.all([chip.boundingBox(), handle.boundingBox(), grip.boundingBox()]);
  expect(handleBox!.width).toBeGreaterThanOrEqual(44);
  expect(handleBox!.height).toBeGreaterThanOrEqual(44);
  expect(Math.round(gripBox!.width)).toBe(22);
  expect(Math.round(gripBox!.height)).toBe(22);
  expect(gripBox!.x).toBeGreaterThanOrEqual(chipBox!.x + chipBox!.width);
  expect(gripBox!.y).toBeGreaterThanOrEqual(chipBox!.y + chipBox!.height);

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const edited = await downloadPdf(page);
  const { text } = await readText(edited);
  expect(text[0]).toContain('Direct typed note');
});

test('multi-page PDFs scroll naturally without pagination controls and accept edits on page 2', async ({ page }) => {
  await page.goto('/app/edit-pdf/');
  await pickPdf(page, await twoPagePdf());
  const sheets = page.locator('[data-stage] [data-page-index]');
  await expect(sheets).toHaveCount(2);
  await expect(page.locator('.editor-pagination, [data-prev], [data-next], [data-page], [data-page-count]')).toHaveCount(0);

  // Place a note on page 1, then scroll naturally to page 2 and place a note there too.
  await page.getByLabel('Text to add').fill('Page one stamp');
  await sheets.nth(0).locator('.edit-overlay').click({ position: { x: 80, y: 120 } });
  await sheets.nth(1).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(page.getByRole('img', { name: 'Preview of page 2' })).toBeVisible();
  await expect(page.locator('[data-sheet]')).toHaveAttribute('data-page-index', '1');
  await page.getByLabel('Text to add').fill('Page two stamp');
  await sheets.nth(1).locator('.edit-overlay').click({ position: { x: 80, y: 120 } });

  await expect(sheets.nth(0).locator('[data-edit-object]')).toHaveCount(1);
  await expect(sheets.nth(1).locator('[data-edit-object]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const edited = await downloadPdf(page);
  const { text } = await readText(edited);
  expect(text[0]).toContain('Page one stamp');
  expect(text[1]).toContain('Page two stamp');
});
