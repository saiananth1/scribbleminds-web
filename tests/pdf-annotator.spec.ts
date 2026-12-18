import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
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
      text: await Promise.all(
        Array.from({ length: document.numPages }, async (_, index) => {
          const content = await (await document.getPage(index + 1)).getTextContent();
          return content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
        }),
      ),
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
        byCode.get(fn) === 'constructPath' && Array.isArray(ops.argsArray[index])
          ? [ops.argsArray[index][0] as number]
          : [],
      ),
    };
  } finally {
    await task.destroy();
  }
}

async function placeAt(page: Page, fx = 0.2, fy = 0.2) {
  const before = await page.locator('[data-annotation]').count();
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
  await expect(page.locator('[data-annotation]')).toHaveCount(before + 1);
}

async function drawStroke(page: Page) {
  const before = await page.locator('[data-annotation]').count();
  const box = (await page.locator('[data-overlay]').boundingBox())!;
  const x = box.x + box.width * 0.2;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(x + step * 12, y + step * 6);
  }
  await page.mouse.up();
  try {
    await expect(page.locator('[data-annotation]')).toHaveCount(before + 1, { timeout: 2000 });
    return;
  } catch {
    // Mobile emulation may not translate synthetic mouse drags into pointer
    // events; replay the same gesture as real PointerEvents instead.
  }
  await page.locator('[data-overlay]').evaluate((overlay) => {
    const rect = overlay.getBoundingClientRect();
    const at = (fx: number, fy: number) => ({
      clientX: rect.left + rect.width * fx,
      clientY: rect.top + rect.height * fy,
    });
    const fire = (type: string, point: { clientX: number; clientY: number }) =>
      overlay.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          isPrimary: true,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          pointerId: 7,
          ...point,
        }),
      );
    fire('pointerdown', at(0.2, 0.3));
    for (let step = 1; step <= 8; step += 1) fire('pointermove', at(0.2 + step * 0.02, 0.3 + step * 0.01));
    fire('pointerup', at(0.36, 0.38));
  });
  await expect(page.locator('[data-annotation]')).toHaveCount(before + 1);
}

test('a guest highlights, draws, notes, and shapes a PDF with verifiable appearance', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-annotator/');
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

  await placeAt(page, 0.15, 0.12);
  await expect(page.locator('[data-annotations]')).toContainText('Highlight');

  await page.getByLabel('Draw', { exact: true }).check();
  await drawStroke(page);
  await expect(page.locator('[data-annotations]')).toContainText('Drawing');

  await page.getByLabel('Note', { exact: true }).check();
  await page.getByLabel('Note text').fill('Check this figure');
  await placeAt(page, 0.6, 0.6);
  await expect(page.locator('[data-annotations]')).toContainText('Note');

  await page.locator('[data-shapes] summary').click();
  await page.getByLabel('Rectangle', { exact: true }).check();
  await placeAt(page, 0.55, 0.75);
  await expect(page.locator('[data-annotation]')).toHaveCount(4);

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(page.locator('[data-save]')).toBeHidden();
  await expect(page.locator('[data-result] .wb-stamp-title')).toHaveText('PDF ready');
  await expect(page.locator('[data-summary]')).toContainText('4 annotations ·');
  await expect(page.locator('[data-result]')).not.toContainText('.pdf');
  const annotated = await downloadPdf(page);
  const { pages, text } = await readText(annotated);
  expect(pages).toBe(2);
  expect(text[0]).toContain('Original report line one');
  expect(text[0]).toContain('Check this figure');
  const { names, paints } = await inspectOperators(annotated, 1);
  expect(names).not.toContain('paintImageXObject');
  expect(paints).toContain(OPS.fill);
  expect(paints).toContain(OPS.stroke);
  expect(privateRequests).toEqual([]);
});

test('flatten option keeps annotation appearance intact', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  await placeAt(page, 0.15, 0.12);
  await page.getByLabel('Note', { exact: true }).check();
  await page.getByLabel('Note text').fill('Flatten me');
  await placeAt(page, 0.6, 0.6);
  await page.getByLabel('Flatten form fields on export').check();

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const flattened = await downloadPdf(page);
  const { text } = await readText(flattened);
  expect(text[0]).toContain('Flatten me');
  const { paints } = await inspectOperators(flattened, 1);
  expect(paints).toContain(OPS.fill);
});

test('keyboard-only annotation moves, resizes, and deletes at 320px', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  await page.locator('[data-overlay]').focus();
  await page.keyboard.press('Enter');
  const chip = page.locator('[data-annotation]');
  await expect(chip).toHaveCount(1);
  await chip.focus();
  const before = await chip.evaluate((node) => (node as HTMLElement).style.left);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const after = await chip.evaluate((node) => (node as HTMLElement).style.left);
  expect(after).not.toBe(before);
  await expect(page.locator('[data-annotation-position]')).not.toBeEmpty();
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
  await page.goto('/pdf-tools/pdf-annotator/');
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

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.locator('[data-error]')).toContainText('Add at least one');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  await page.getByLabel('Note', { exact: true }).check();
  const noteBox = (await page.locator('[data-overlay]').boundingBox())!;
  await page.locator('[data-overlay]').click({ position: { x: noteBox.width * 0.6, y: noteBox.height * 0.6 } });
  await expect(page.locator('[data-annotation]')).toHaveCount(1);
  await expect(page.locator('[data-inline-editor]')).toBeFocused();
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.locator('[data-error]')).toContainText('has no text');
  expect(privateRequests).toEqual([]);
});

test('a user can type directly inside highlight, note, and shape boxes and export the text', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();

  // Place default Highlight box, click inside it, and type directly in the box.
  await placeAt(page, 0.2, 0.15);
  await page.locator('[data-annotation][data-kind="highlight"]').click();
  const highlightEditor = page.locator('[data-annotation][data-kind="highlight"] [data-inline-editor]');
  await expect(highlightEditor).toBeVisible();
  await expect(highlightEditor).toBeFocused();
  await highlightEditor.fill('Highlight inline text');
  await page.keyboard.press('Escape');
  await expect(highlightEditor).toHaveCount(0);

  // Place a Note box without pre-filling the sidebar and type multi-line text directly inside it.
  await page.getByLabel('Note', { exact: true }).check();
  await placeAt(page, 0.55, 0.45);
  const noteEditor = page.locator('[data-annotation][data-kind="note"] [data-inline-editor]');
  await expect(noteEditor).toBeFocused();
  await noteEditor.fill('Line one\nLine two');
  await expect(page.getByLabel('Note text')).toHaveValue('Line one\nLine two');

  // Place a Rectangle and start typing directly once selected.
  await page.locator('[data-shapes] summary').click();
  await page.getByLabel('Rectangle', { exact: true }).check();
  await placeAt(page, 0.2, 0.65);
  await page.locator('[data-annotation][data-kind="rect"]').click();
  const rectEditor = page.locator('[data-annotation][data-kind="rect"] [data-inline-editor]');
  await expect(rectEditor).toBeFocused();
  await rectEditor.fill('Box label');

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const annotated = await downloadPdf(page);
  const { text } = await readText(annotated);
  expect(text[0]).toContain('Highlight inline text');
  expect(text[0]).toContain('Line one');
  expect(text[0]).toContain('Line two');
  expect(text[0]).toContain('Box label');
});

test('a guest completes the app annotate flow with export', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await placeAt(page, 0.2, 0.15);
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const annotated = await downloadPdf(page);
  const { text } = await readText(annotated);
  expect(text.join(' ')).toContain('Original report line one');
});

test('right pane edits, duplicates, undoes and exports formatted text and markup', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await page.getByLabel('Add text', { exact: true }).check();
  await placeAt(page);
  await page.locator('[data-inline-editor]').fill('Review copy');
  await page.locator('[data-inline-editor]').press('Escape');
  await page.getByRole('combobox', { name: 'Font', exact: true }).selectOption('times');
  await page.getByLabel('Bold', { exact: true }).check();
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.locator('[data-annotation]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('[data-annotation]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.locator('[data-annotation]')).toHaveCount(2);
  for (const [i, label] of ['Underline', 'Strikethrough', 'Squiggle', 'Line', 'Checkmark', 'Cross'].entries()) {
    if (['Line', 'Checkmark', 'Cross'].includes(label)) await page.locator('[data-shapes] summary').click();
    await page.getByLabel(label, { exact: true }).check();
    await placeAt(page, 0.1, 0.35 + i * 0.1);
  }
  await page.getByText('Watermark', { exact: true }).click();
  await page.getByLabel('Text on all pages').fill('DRAFT');
  await page.getByText('Save PDF', { exact: true }).click();
  const { text } = await readText(await downloadPdf(page));
  expect(text[0]).toContain('Review copy');
  expect(text[1]).toContain('DRAFT');
});

test('page search, thumbnails, crop, rotate, copy, insert and delete change the saved document', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await page.getByText('Pages & search').click();
  await page.getByLabel('Find in PDF').fill('appendix');
  await page.getByText('Find next').click();
  await expect(page.locator('[data-sheet]')).toHaveAttribute('data-page-index', '1');
  await page.getByText('Copy page', { exact: true }).click();
  await expect(page.locator('[data-sheet]')).toHaveAttribute('data-page-index', '2');
  await page.getByText('Rotate page', { exact: true }).click();
  await page.getByLabel('Crop each edge (%)').fill('10');
  await page.getByLabel('Crop each edge (%)').press('Tab');
  await page.getByText('Add page', { exact: true }).click();
  await expect(page.locator('[data-sheet]')).toHaveAttribute('data-page-index', '3');
  await page.getByText('Delete page', { exact: true }).click();
  await page.getByText('Move earlier', { exact: true }).click();
  await expect(page.locator('[data-sheet]')).toHaveAttribute('data-page-index', '1');
  await page.getByRole('button', { name: 'Go to page 1' }).click();
  await page.getByText('Save PDF', { exact: true }).click();
  const pdf = await PDFDocument.load(await downloadPdf(page));
  expect(pdf.getPageCount()).toBe(3);
  expect(pdf.getPage(1).getRotation().angle).toBe(90);
  expect(pdf.getPage(1).getCropBox().width).toBeCloseTo(476);
});

test('redaction rebuilds the file without recoverable original text', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await page.getByLabel('Redact', { exact: true }).check();
  await placeAt(page, 0.1, 0.07);
  await page.getByText('Save PDF', { exact: true }).click();
  const bytes = await downloadPdf(page);
  expect((await readText(bytes)).text).toEqual(['', '']);
  expect((await inspectOperators(bytes, 1)).names.join(' ')).toContain('paintImageXObject');
});

test('image placement, rotation, highlighter and eraser work together', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await page.getByLabel('Image', { exact: true }).check();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.getContext('2d')!.fillRect(0, 0, 300, 150);
    return canvas.toDataURL().split(',')[1];
  });
  await page
    .locator('[data-image]')
    .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('[data-status]')).toContainText('place the image');
  await placeAt(page, 0.45, 0.6);
  await page.getByLabel('Rotation (°)').fill('30');
  await page.getByLabel('Rotation (°)').press('Tab');
  await expect(page.locator('[data-annotation]')).toHaveCSS('transform', /matrix/);
  await page.getByLabel('Highlighter', { exact: true }).check();
  await drawStroke(page);
  await expect(page.locator('[data-ink-of]')).toHaveAttribute('stroke-opacity', '0.35');
  await page.getByLabel('Eraser', { exact: true }).check();
  await page.locator('[data-annotation][data-kind=ink]').click();
  await expect(page.locator('[data-annotation]')).toHaveCount(1);
  await page.getByText('Save PDF', { exact: true }).click();
  expect((await inspectOperators(await downloadPdf(page), 1)).names).toContain('paintImageXObject');
});

test('recognizes a scanned page in the right pane and exports searchable text', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/app/pdf-annotator/');
  await page.locator('[data-picker]').setInputFiles('tests/fixtures/examples/pdf-ocr/scanned-invoice.pdf');
  await page.getByText('Pages & search').click();
  await page.getByRole('button', { name: 'Recognize text' }).click();
  await expect(page.locator('[data-ocr-status]')).toContainText('Text recognized', { timeout: 60000 });
  await page.getByLabel('Find in PDF').fill('invoice');
  await page.getByText('Find next').click();
  await expect(page.locator('[data-status]')).toContainText('Found on page 1');
  await page.getByText('Save PDF', { exact: true }).click();
  expect((await readText(await downloadPdf(page))).text).toEqual(['SAMPLE INVOICE 1482']);
});

test('right pane groups tools and follows the active annotation', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  const panel = page.locator('.edit-panel');
  await expect(panel.locator('.edit-commands')).toHaveText('');
  const picker = panel.locator('[data-shapes]');
  await expect(picker.locator('.palette')).toBeHidden();
  await picker.locator('summary').click();
  await expect(picker.getByRole('radio')).toHaveCount(6);
  await picker.getByLabel('Ellipse').check();
  await expect(picker.locator('.palette')).toBeHidden();
  await expect(picker.locator('summary')).toContainText('Ellipse');
  for (const name of ['Insert', 'Draw & erase', 'Text markup']) {
    await expect(panel.getByRole('group', { name }).locator('svg').first()).toBeVisible();
  }
  await panel.getByRole('radio', { name: 'Select', exact: true }).check();
  await expect(panel.locator('[data-style-title]')).toBeHidden();
  await panel.getByRole('radio', { name: 'Add text' }).check();
  await expect(panel.locator('[data-style-title]')).toHaveText('Text style');
  await panel.getByRole('radio', { name: 'Blue' }).check();
  await expect(panel.locator('[data-color][value="blue"]')).toBeChecked();
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('note background follows the picker before placement, on selection and in the saved PDF', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await page.getByLabel('Note', { exact: true }).check();
  await expect(page.locator('[data-color-label]')).toHaveText('Note background');
  await page.locator('[data-color][value="blue"]').check();
  await placeAt(page, 0.2, 0.25);
  const note = page.locator('[data-annotation][data-kind="note"]');
  await expect(note).toHaveCSS('background-color', 'rgb(34, 81, 255)');
  const editor = note.locator('[data-inline-editor]');
  await expect(editor).toHaveCSS('color', 'rgb(255, 255, 255)');
  await editor.fill('Review');
  await page.locator('[data-color][value="red"]').check();
  await expect(note).toHaveCSS('background-color', 'rgb(213, 31, 49)');
  await page.locator('[data-custom-color]').fill('#88ee99');
  await expect(note).toHaveCSS('background-color', 'rgb(136, 238, 153)');
  await expect(note).toHaveCSS('color', 'rgb(0, 0, 0)');
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const bytes = await downloadPdf(page);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const ops = await (await (await task.promise).getPage(1)).getOperatorList();
    const fills = ops.fnArray.flatMap((code, i) => code === OPS.setFillRGBColor ? [ops.argsArray[i][0]] : []);
    expect(fills).toContain('#88ee99');
    expect(fills.at(-1)).toBe('#000000');
  } finally {
    await task.destroy();
  }
});

test('scrolling between pages keeps annotations on the right sheet and in the exported PDF', async ({ page }) => {
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  const sheets = page.locator('[data-stage] [data-page-index]');
  await expect(sheets).toHaveCount(2);
  await expect(page.locator('.editor-pagination, [data-prev], [data-next], [data-page], [data-page-count]')).toHaveCount(0);
  await page.getByLabel('Note', { exact: true }).check();
  for (const i of [0, 1, 0]) {
    const sheet = sheets.nth(i);
    await sheet.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(sheet).toHaveAttribute('data-sheet', '');
    await expect(sheet.locator('canvas')).toBeInViewport();
    if (await sheet.locator('[data-annotation]').count()) break;
    await placeAt(page, 0.3, 0.45);
    await sheet.locator('[data-inline-editor]').fill('Review page ' + (i + 1));
  }
  await expect(sheets.first().locator('[data-annotation]')).toHaveCount(1);
  await expect(sheets.last().locator('[data-annotation]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const { text } = await readText(await downloadPdf(page));
  expect(text[0]).toContain('Review page 1');
  expect(text[1]).toContain('Review page 2');
});

test('placed annotation rows select the mark and provide a separate delete icon', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await placeAt(page, 0.2, 0.25);
  await placeAt(page, 0.2, 0.6);
  const list = page.locator('[data-annotations]');
  const first = list.getByRole('button', { name: 'Select Highlight 1 on page 1' });
  await expect(first.locator('svg')).toBeVisible();
  await first.click();
  await expect(first).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-annotation]').first()).toHaveAttribute('data-selected', '');
  const remove = list.getByRole('button', { name: 'Delete Highlight 1' });
  await expect(remove.locator('svg')).toBeVisible();
  await expect(remove).toHaveText('');
  expect(await list.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await remove.click();
  await expect(list.locator('li')).toHaveCount(1);
  await expect(page.locator('[data-annotation]')).toHaveCount(1);
});

test('selecting a placed highlight keeps the settings list in place', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 680 });
  await page.goto('/app/pdf-annotator/');
  await pickPdf(page, await twoPagePdf());
  await expect(page.getByText('Page 1 ready.')).toBeVisible();
  await placeAt(page, 0.15, 0.25);
  await placeAt(page, 0.15, 0.55);
  const panel = page.locator('.edit-panel');
  const row = panel.getByRole('button', { name: 'Select Highlight 1 on page 1' });
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const before = await panel.evaluate(el => el.scrollTop);
  expect(before).toBeGreaterThan(0);
  const top = (await row.boundingBox())!.y;
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-annotation]').first()).toHaveAttribute('data-selected', '');
  expect(await panel.evaluate(el => el.scrollTop)).toBeCloseTo(before, 0);
  expect((await row.boundingBox())!.y).toBeCloseTo(top, 0);
  await page.locator('[data-annotation]').last().click();
  await expect(panel.getByRole('button', { name: 'Select Highlight 2 on page 1' })).toHaveAttribute('aria-current', 'true');
  expect(await panel.evaluate(el => el.scrollTop)).toBeCloseTo(before, 0);
});
