import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function threePagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Cover page alpha', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Body page beta', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Signature page gamma', { x: 45, y: 430, size: 22 });
  return pdf.save();
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const pages = await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return { text: text.items.flatMap((item) => 'str' in item ? [item.str] : []).join(' '), count: document.numPages };
    }));
    return pages.map((entry) => entry.text);
  } finally {
    await task.destroy();
  }
}

async function pageCount(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    return (await task.promise).numPages;
  } finally {
    await task.destroy();
  }
}

test('a typed signature can be placed on a chosen page with a live preview before download', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await threePagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await expect(page.locator('[data-stage] [data-page-index]')).toHaveCount(3);
  await expect(page.locator('.editor-pagination, [data-prev], [data-next], [data-page], [data-page-count]')).toHaveCount(0);
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();

  // Scroll naturally to the first page and place the signature by clicking page 1 directly.
  const page1Sheet = page.locator('[data-stage] [data-page-index="0"]');
  await page1Sheet.scrollIntoViewIfNeeded();
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await expect(page.locator('[data-name-count]')).toHaveText('12/80');
  await page.getByLabel('Handwritten').check();
  await page.getByLabel('Signing blue').check();
  await page1Sheet.locator('.sign-overlay').click({ position: { x: 60, y: 80 } });
  const chip = page.locator('[data-sig-chip]');
  await expect(chip).toBeVisible();
  await expect(chip).toContainText('Amelia Reyes');
  await expect(page.locator('[data-sig-position]')).toContainText('page 1 of 3');
  await expect(chip).toHaveCSS('color', 'rgb(34, 81, 255)');

  // The placed chip is the pre-download preview: sign and verify placement.
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(page.locator('[data-summary]')).toContainText('Signed on page');
  const signed = await downloadPdf(page);
  expect(await pageCount(signed)).toBe(3);
  const text = await readText(signed);
  expect(text[0]).toContain('Amelia Reyes');
  expect(text[0]).toContain('Cover page alpha');
  expect(text[1]).not.toContain('Amelia Reyes');
  expect(text[2]).not.toContain('Amelia Reyes');
  expect(privateRequests).toEqual([]);
});

test('a drawn signature exports an image stamp without uploading', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await page.getByLabel('Drawn signature').check();
  const pad = page.locator('[data-draw-pad]');
  await expect(pad).toBeVisible();
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(box.x + 20 + step * 12, box.y + 40 + (step % 2 ? -14 : 14));
  }
  await page.mouse.up();
  await expect(page.locator('[data-sig-chip] img')).toBeVisible();
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  const signed = await downloadPdf(page);
  expect(await pageCount(signed)).toBe(3);
  const text = await readText(signed);
  expect(text.join(' ')).toContain('Signature page gamma');
  const raw = Buffer.from(signed).toString('latin1');
  expect(raw).toContain('Image');
  const inputRaw = Buffer.from(await threePagePdf()).toString('latin1');
  expect(inputRaw).not.toContain('Image');
});

test('the default run keeps the legacy last-page stamp', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  // Untouched chip starts bottom-left on the last page.
  const chipBox = (await page.locator('[data-sig-chip]').boundingBox())!;
  const sheetBox = (await page.locator('[data-sheet]').boundingBox())!;
  expect(chipBox.x - sheetBox.x).toBeLessThan(sheetBox.width / 2);
  expect(chipBox.y - sheetBox.y).toBeGreaterThan(sheetBox.height / 2);
  await expect(page.locator('[data-sig-position]')).toContainText('page 3 of 3');
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const signed = await downloadPdf(page);
  const text = await readText(signed);
  expect(text[2]).toContain('Amelia Reyes');
  expect(text[2]).toContain('Signed by Amelia Reyes on');
  expect(text[0]).not.toContain('Amelia Reyes');
  expect(text[1]).not.toContain('Amelia Reyes');
});

test('signing validates input, supports keyboard placement, and reflows at 320px', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await threePagePdf());

  // Empty signature blocks with an inline message and no download.
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  await expect(page.locator('[data-error]')).toContainText('Enter the name');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Non-Latin input is flagged before running.
  await page.getByLabel('Full name', { exact: true }).fill('Amelia 😀');
  await expect(page.locator('[data-error]')).toContainText('Latin');
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await expect(page.locator('[data-error]')).toBeEmpty();

  // Keyboard-only placement: focus the chip and move it with arrow keys.
  const chip = page.locator('[data-sig-chip]');
  await chip.focus();
  const before = await chip.evaluate((node) => (node as HTMLElement).style.left);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const after = await chip.evaluate((node) => (node as HTMLElement).style.left);
  expect(after).not.toBe(before);
  await expect(page.locator('[data-sig-position]')).not.toBeEmpty();

  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  expect(privateRequests).toEqual([]);

  await page.setViewportSize({ width: 320, height: 700 });
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
});

test('adjust and re-sign replaces the stamp, and start over clears everything', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  await pickPdf(page, await threePagePdf());
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();

  await page.getByRole('button', { name: 'Adjust signature' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Amelia Reyes');
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const signed = await downloadPdf(page);
  const text = await readText(signed);
  const occurrences = text.join(' ').split('Amelia Reyes').length - 1;
  expect(occurrences).toBe(2);

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('[data-workspace]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeVisible();
});

test('a guest completes the app sign flow with placement', async ({ page }) => {
  await page.goto('/app/sign-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.locator('[data-workspace]')).toBeVisible();
  await page.getByLabel('Full name', { exact: true }).fill('Jordan Lee');
  await page.locator('[data-overlay]').click({ position: { x: 200, y: 120 } });
  await expect(page.locator('[data-sig-chip]')).toBeVisible();
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const signed = await downloadPdf(page);
  expect((await readText(signed)).join(' ')).toContain('Jordan Lee');
});

test('unchecking include date line omits the dated label in preview and export', async ({ page }) => {
  await page.goto('/app/sign-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');

  const dateToggle = page.getByLabel('Include date line', { exact: true });
  await expect(dateToggle).toBeChecked();
  await expect(page.locator('[data-sig-chip]')).toContainText('Signed by Amelia Reyes on');

  await dateToggle.uncheck();
  await expect(page.locator('[data-sig-chip]')).toContainText('Amelia Reyes');
  await expect(page.locator('[data-sig-chip]')).not.toContainText('Signed by');

  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const signed = await downloadPdf(page);
  const text = await readText(signed);
  expect(text[2]).toContain('Amelia Reyes');
  expect(text[2]).not.toContain('Signed by');
});

test('multiple signatures can be placed across pages and exported together', async ({ page }) => {
  await page.goto('/app/sign-pdf/');
  await pickPdf(page, await threePagePdf());
  await expect(page.locator('[data-sheet] canvas')).toBeVisible();

  // Place first signature on page 3 (default last page).
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await page.getByRole('button', { name: 'Add signature to page', exact: true }).click();
  await expect(page.locator('[data-placed-signatures] li')).toHaveCount(1);
  await expect(page.locator('[data-placed-signatures]')).toContainText('Amelia Reyes · page 3');
  await expect(page.locator('[data-pinned-sig]')).toHaveCount(1);

  // Scroll naturally to page 1 and place a second signer without date line.
  const page1Sheet = page.locator('[data-stage] [data-page-index="0"]');
  await page1Sheet.scrollIntoViewIfNeeded();
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await page.getByLabel('Full name', { exact: true }).fill('Jordan Lee');
  await page.getByLabel('Include date line', { exact: true }).uncheck();
  await page1Sheet.locator('.sign-overlay').click({ position: { x: 80, y: 120 } });
  await page.getByRole('button', { name: 'Add signature to page', exact: true }).click();
  await expect(page.locator('[data-placed-signatures] li')).toHaveCount(2);

  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  await expect(page.locator('[data-summary]')).toContainText('2 signatures placed');
  const signed = await downloadPdf(page);
  const text = await readText(signed);
  expect(text[0]).toContain('Jordan Lee');
  expect(text[0]).not.toContain('Signed by Jordan Lee');
  expect(text[1]).not.toContain('Amelia Reyes');
  expect(text[1]).not.toContain('Jordan Lee');
  expect(text[2]).toContain('Amelia Reyes');
  expect(text[2]).toContain('Signed by Amelia Reyes on');
});
