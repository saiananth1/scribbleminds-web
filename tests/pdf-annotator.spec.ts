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
    const at = (fx: number, fy: number) => ({ clientX: rect.left + rect.width * fx, clientY: rect.top + rect.height * fy });
    const fire = (type: string, point: { clientX: number; clientY: number }) =>
      overlay.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 7, ...point,
      }));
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

  await page.getByLabel('Rectangle', { exact: true }).check();
  await placeAt(page, 0.55, 0.75);
  await expect(page.locator('[data-annotation]')).toHaveCount(4);

  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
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
  await expect(page.locator('[data-annotation]')).toHaveCount(0);
  await expect(page.locator('[data-error]')).toContainText('Type the note text');
  expect(privateRequests).toEqual([]);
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
