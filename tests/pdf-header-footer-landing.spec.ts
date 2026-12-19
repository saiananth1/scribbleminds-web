import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument } from 'pdf-lib';

// Probe fixtures (see .scratch/pdf-header-footer-probe/probe.mjs, mirroring the
// pdf-header-footer branch in src/tools/suite/pdf-workbench-suite.ts):
// a generated 3-page 612 x 792 pt PDF (1,527 bytes). agreement-confidential-header.pdf
// beside it is the probe output for the default label CONFIDENTIAL: 2,313 bytes,
// stamps at x = 48 pt, y = 764 pt (height - 28) on every page.
const exampleInput = fileURLToPath(new URL('./fixtures/examples/pdf-header-footer/agreement-input.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('./fixtures/examples/pdf-header-footer/agreement-confidential-header.pdf', import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.removeItem('preview-zoom:pdf-header-footer'));
});

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

/** Extract text items with PDF-space positions to verify stamp geometry. */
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

function stampOn(items: { text: string; x: number; y: number }[], text: string) {
  const stamp = items.find((item) => item.text === text);
  expect(stamp, `stamp "${text}" present`).toBeTruthy();
  return stamp!;
}

function expectStamps(pages: Awaited<ReturnType<typeof readPlaced>>, text: string, y = 764) {
  expect(pages).toHaveLength(3);
  for (const items of pages) {
    const stamp = stampOn(items, text);
    expect(stamp.x).toBeCloseTo(48, 3);
    expect(stamp.y).toBeCloseTo(y, 3);
  }
}

async function runAndDownload(page: Page, pageCount = 3) {
  const link = page.getByRole('link', { name: 'Download agreement-input-header-footer.pdf', exact: true });
  await expect(link).toHaveCount(0);
  const run = page.getByRole('button', { name: /Add Header\/Footer/ });
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText(`${pageCount} ${pageCount === 1 ? 'page' : 'pages'} updated`, { timeout: 60_000 });
  await expect(run).toBeHidden();
  await expect(page.locator('.wb-stamp-confirmation')).toBeVisible();
  await expect(page.locator('.wb-stamp-title')).toHaveText('PDF ready');
  await expect(page.locator('[data-wb-status]')).toBeEmpty();
  await expect(link).toBeVisible();
  return download(page, link);
}

test('pdf-header-footer landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-header-footer/');
});

test('private fixture files match the probe: input has no stamps, output carries CONFIDENTIAL at the probed position', async () => {
  const inputBytes = await readFile(exampleInput);
  const outputBytes = await readFile(exampleOutput);
  expect(inputBytes.length).toBe(1527);
  expect(outputBytes.length).toBe(2313);

  const inputPages = await readPlaced(inputBytes);
  expect(inputPages).toHaveLength(3);
  for (const items of inputPages) {
    expect(items.map((item) => item.text)).not.toContain('CONFIDENTIAL');
  }

  const outputPages = await readPlaced(outputBytes);
  expectStamps(outputPages, 'CONFIDENTIAL');
  for (const items of outputPages) {
    expect(items.some((item) => item.text.startsWith('Agreement'))).toBe(true);
  }
});

test('test fixture runs through the real controls: default, custom and empty labels stamp every page at top left', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);

  // Untouched field: the registry default CONFIDENTIAL.
  await expect(page.getByRole('textbox', { name: 'Header', exact: true })).toHaveValue('CONFIDENTIAL');
  const stamp = page.locator('[data-header-stamp-preview] text');
  await expect(stamp).toHaveText(Array(3).fill('CONFIDENTIAL'));
  await expect(stamp.first()).toHaveAttribute('x', '48');
  await expect(stamp.first()).toHaveAttribute('y', '28');
  const run = page.getByRole('button', { name: /Add Header\/Footer/ });
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('3 pages updated', { timeout: 60_000 });
  await expect(run).toBeHidden();
  await expect(page.locator('[data-wb-status]')).toBeEmpty();
  await expect(page.locator('[data-wb-actions] a')).toHaveText('Download PDF');
  await expect(page.locator('.wb-stamp-check svg path')).toBeVisible();
  await expect(page.locator('.wb-stamp-check circle')).toHaveCount(0);
  const defaults = await download(page, page.getByRole('link', { name: 'Download agreement-input-header-footer.pdf', exact: true }));
  expect(defaults.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(defaults.bytes), 'CONFIDENTIAL');

  // Custom label: same fixed spot, new text on all three pages.
  const customLabel = 'ACME Legal - Confidential Draft 2026';
  await page.getByRole('textbox', { name: 'Header', exact: true }).fill(customLabel);
  await expect(stamp).toHaveText(Array(3).fill(customLabel));
  await expect(run).toBeVisible();
  await expect(page.locator('.wb-stamp-confirmation')).toBeHidden();
  const custom = await runAndDownload(page);
  expect(custom.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(custom.bytes), customLabel);

  // Cleared field: the processor falls back to DOC.
  await page.getByRole('textbox', { name: 'Header', exact: true }).fill('');
  await expect(stamp).toHaveText(Array(3).fill('DOC'));
  const emptied = await runAndDownload(page);
  expect(emptied.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(emptied.bytes), 'DOC');
});

test('pdf-header-footer previews and exports an optional footer on every page', async ({ page, isMobile }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const header = page.getByRole('textbox', { name: 'Header', exact: true });
  const footer = page.getByRole('textbox', { name: 'Footer', exact: true });
  const headerStamps = page.locator('[data-header-stamp-preview] text');
  const footerStamps = page.locator('[data-footer-stamp-preview] text');
  await expect(headerStamps).toHaveText(Array(3).fill('CONFIDENTIAL'));
  await expect(footerStamps).toHaveCount(0);

  await footer.fill('Internal review copy');
  await expect(footerStamps).toHaveText(Array(3).fill('Internal review copy'));
  await expect(footerStamps.first()).toHaveAttribute('x', '48');
  await expect(footerStamps.first()).toHaveAttribute('y', '764');
  await expect(page.locator('[data-zoom-label]')).toHaveText(isMobile ? '100%' : '200%');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText(isMobile ? '125%' : '250%');
  await expect(footerStamps).toHaveText(Array(3).fill('Internal review copy'));
  const combined = await readPlaced((await runAndDownload(page)).bytes);
  expectStamps(combined, 'CONFIDENTIAL');
  expectStamps(combined, 'Internal review copy', 28);

  await footer.fill('Archive copy');
  await expect(footerStamps).toHaveText(Array(3).fill('Archive copy'));
  await expect(page.getByRole('link', { name: /Download agreement-input/ })).toHaveCount(0);
  await header.fill('');
  await expect(headerStamps).toHaveCount(0);
  const footerOnly = await readPlaced((await runAndDownload(page)).bytes);
  expectStamps(footerOnly, 'Archive copy', 28);
  for (const items of footerOnly) {
    expect(items.some(({ text, y }) => text === 'CONFIDENTIAL' || y === 764)).toBe(false);
  }

  await footer.fill('');
  await expect(footerStamps).toHaveCount(0);
  await expect(headerStamps).toHaveText(Array(3).fill('DOC'));
});

test('independent header and footer alignment and color match the preview and exported PDF', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const header = page.getByRole('region', { name: 'Header', exact: true });
  const footer = page.getByRole('region', { name: 'Footer', exact: true });
  const headerFormat = header.locator('.stamp-format');
  const footerFormat = footer.locator('.stamp-format');
  const headerAlignment = page.getByRole('radiogroup', { name: 'Header alignment' });
  const footerAlignment = page.getByRole('radiogroup', { name: 'Footer alignment' });
  const headerColor = header.getByLabel('Custom color', { exact: true });
  const footerColor = footer.getByLabel('Custom color', { exact: true });
  const headerStamps = page.locator('[data-header-stamp-preview] text');
  const footerStamps = page.locator('[data-footer-stamp-preview] text');
  await expect(headerFormat).not.toHaveAttribute('open', '');
  await expect(footerFormat).not.toHaveAttribute('open', '');
  await expect(headerAlignment).toBeVisible();
  await expect(footerAlignment).toBeVisible();
  await expect(headerColor).toBeHidden();
  await expect(footerColor).toBeHidden();
  await expect(headerStamps).toHaveText(Array(3).fill('CONFIDENTIAL'));

  await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Internal review copy');
  await expect(footerStamps).toHaveText(Array(3).fill('Internal review copy'));

  await expect(page.getByText('20 / 64')).toBeVisible();
  await expect(headerAlignment.getByRole('radio', { name: 'Left' })).toBeChecked();
  await expect(footerAlignment.getByRole('radio', { name: 'Left' })).toBeChecked();
  await headerAlignment.getByRole('radio', { name: 'Right' }).check();
  await expect(headerStamps.first()).toHaveAttribute('y', '28');
  expect(Number(await headerStamps.first().getAttribute('x'))).toBeGreaterThan(400);
  await footerAlignment.getByRole('radio', { name: 'Center' }).check();
  await expect(footerStamps.first()).toHaveAttribute('y', '764');
  expect(Number(await footerStamps.first().getAttribute('x'))).toBeGreaterThan(150);

  await expect(headerStamps.first()).toHaveAttribute('fill', '#000000');
  await headerFormat.locator('summary').click();
  await header.getByLabel('Text color', { exact: true }).selectOption('custom');
  await header.getByLabel('Bold text').check();
  await headerColor.fill('#3366cc');
  await expect(footerFormat).not.toHaveAttribute('open', '');
  await expect(footerStamps.first()).toHaveAttribute('fill', '#000000');
  await footerFormat.locator('summary').click();
  await footer.getByLabel('Text color', { exact: true }).selectOption('custom');
  await footerColor.fill('#cc3333');
  await expect(header.getByText('#3366cc')).toBeVisible();
  await expect(footer.getByText('#cc3333')).toBeVisible();
  for (const stamp of await headerStamps.all()) {
    await expect(stamp).toHaveAttribute('fill', '#3366cc');
  }
  for (const stamp of await footerStamps.all()) {
    await expect(stamp).toHaveAttribute('fill', '#cc3333');
  }
  const output = (await runAndDownload(page)).bytes;
  const task = getDocument({ data: new Uint8Array(output), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    for (let index = 1; index <= pdf.numPages; index++) {
      const { fnArray, argsArray } = await (await pdf.getPage(index)).getOperatorList();
      const stampColors = argsArray.filter((args, i) => fnArray[i] === OPS.setFillRGBColor && ['#3366cc', '#cc3333'].includes(args?.[0]));
      expect(stampColors).toEqual([['#3366cc'], ['#cc3333']]);
    }
  } finally {
    await task.destroy();
  }
  const movedPages = await readPlaced(output);
  for (const items of movedPages) {
    const header = stampOn(items, 'CONFIDENTIAL');
    expect(header.x).toBeGreaterThan(400);
    expect(header.y).toBeCloseTo(764, 3);
    const footer = stampOn(items, 'Internal review copy');
    expect(footer.x).toBeGreaterThan(150);
    expect(footer.y).toBeCloseTo(28, 3);
  }

  await headerAlignment.getByRole('radio', { name: 'Center' }).check();
  await footerAlignment.getByRole('radio', { name: 'Right' }).check();
  await expect(page.locator('[data-header-stamp-preview]').first()).toHaveAttribute('data-placement', 'top-center');
  await expect(page.locator('[data-footer-stamp-preview]').first()).toHaveAttribute('data-placement', 'bottom-right');
  const realigned = await readPlaced((await runAndDownload(page)).bytes);
  for (const items of realigned) {
    const header = stampOn(items, 'CONFIDENTIAL');
    expect(header.x).toBeCloseTo(268.78, 2);
    expect(header.y).toBeCloseTo(764, 3);
    const footer = stampOn(items, 'Internal review copy');
    expect(footer.x).toBeGreaterThan(400);
    expect(footer.y).toBeCloseTo(28, 3);
  }
});

test('Style and Apply to use the same font and pages in the preview and file', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const header = page.getByRole('region', { name: 'Header', exact: true });
  await header.locator('summary').click();
  await expect(header.getByLabel('Font size')).toHaveValue('medium');
  await expect(header.getByLabel('Bold text')).not.toBeChecked();
  await header.getByLabel('Bold text').check();
  await header.getByLabel('Text color').selectOption({ label: 'Blue' });
  await page.getByRole('textbox', { name: 'Footer' }).fill('Archive');
  const pages = page.locator('.preview-paper');
  const scope = page.getByLabel('Apply to');
  await expect(pages).toHaveCount(3);
  for (const [value, expected] of [['first', [1]], ['last', [3]], ['even', [2]], ['all', [1, 2, 3]], ['odd', [1, 3]]] as const) {
    await scope.selectOption(value);
    for (const part of ['header', 'footer']) {
      const selected = pages.filter({ has: page.locator(`[data-${part}-stamp-preview]`) });
      await expect.poll(() => selected.evaluateAll(items => items.map(item => Number(item.getAttribute('data-page-number'))))).toEqual(expected);
    }
  }
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(pages).toHaveCount(3);
  await expect(page.locator('[data-header-stamp-preview] text')).toHaveCount(2);
  await expect(page.locator('[data-header-stamp-preview] text').first()).toHaveAttribute('font-weight', '700');
  await expect(page.locator('[data-footer-stamp-preview] text').first()).toHaveAttribute('font-weight', '400');
  const { bytes } = await runAndDownload(page, 2);
  const output = await readPlaced(bytes);
  expect(output).toHaveLength(3);
  for (const index of [0, 2]) {
    expect(stampOn(output[index]!, 'CONFIDENTIAL').y).toBeCloseTo(764);
    expect(stampOn(output[index]!, 'Archive').y).toBeCloseTo(28);
  }
  expect(output[1]!.some(item => ['CONFIDENTIAL', 'Archive'].includes(item.text))).toBe(false);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const first = await (await task.promise).getPage(1);
    const { items } = await first.getTextContent();
    const fonts = items.flatMap(item => 'str' in item && ['CONFIDENTIAL', 'Archive'].includes(item.str) ? [item.fontName] : []);
    expect(new Set(fonts).size).toBe(2);
  } finally {
    await task.destroy();
  }
});

test('Custom keeps the live stamp visible while page numbers are incomplete', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  await page.getByLabel('Apply to').selectOption('custom');
  const group = page.getByRole('region', { name: 'Header', exact: true });
  await group.getByRole('textbox').fill('confidential');
  await group.getByRole('radio', { name: 'Center' }).check();
  await group.locator('summary').click();
  await group.getByLabel('Font size').selectOption('large');
  await group.getByLabel('Text color', { exact: true }).selectOption({ label: 'Red' });
  const stamp = page.locator('[data-header-stamp-preview]').first();
  await expect(stamp.locator('text')).toBeVisible();
  await expect(stamp.locator('text')).toHaveText('confidential');
  await expect(stamp.locator('text')).toHaveAttribute('fill', '#a31b26');
  await expect(stamp).toHaveAttribute('data-placement', 'top-center');
  await expect(stamp).toHaveAttribute('data-stamp-size', 'large');
  const numbers = page.getByLabel('Page numbers', { exact: true });
  await numbers.fill('1,');
  await page.getByRole('textbox', { name: 'Footer' }).fill('Draft');
  await expect(page.locator('[data-footer-stamp-preview] text')).toHaveText(['Draft', 'Draft', 'Draft']);
  await numbers.fill('1, 3');
  await expect(page.locator('.preview-paper').nth(1).locator('svg')).toHaveCount(0);
  await expect(page.locator('[data-footer-stamp-preview] text')).toHaveText(['Draft', 'Draft']);
});

test('Custom stamps only the listed pages and rejects invalid page numbers', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles(exampleInput);
  const scope = page.getByLabel('Apply to');
  const numbers = page.getByLabel('Page numbers', { exact: true });
  const stamps = page.locator('[data-header-stamp-preview]');
  await expect(numbers).toBeHidden();
  await scope.selectOption({ label: 'Custom' });
  await expect(numbers).toBeVisible();
  for (const invalid of ['', '1, 4', '0', '1,,2', 'a']) {
    await numbers.fill(invalid);
    await page.locator('[data-wb-run]').click();
    await expect(numbers).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[data-wb-error]')).toContainText('1 to 3');
    await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
    await expect(stamps).toHaveCount(3);
    await expect(page.locator('[data-page-preview-hint]')).toBeVisible();
  }
  await numbers.fill('3, 1, 3');
  await expect(page.locator('[data-page-preview-hint]')).toBeHidden();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await page.getByRole('textbox', { name: 'Footer' }).fill('Archive');
  await expect(stamps).toHaveCount(2);
  await expect(page.locator('[data-footer-stamp-preview]')).toHaveCount(2);
  await expect(page.locator('.preview-paper').nth(1).locator('svg')).toHaveCount(0);
  const output = await readPlaced((await runAndDownload(page, 2)).bytes);
  expect(output).toHaveLength(3);
  for (const label of ['CONFIDENTIAL', 'Archive']) {
    expect(output.map(items => items.filter(item => item.text === label).length)).toEqual([1, 0, 1]);
  }
  await scope.selectOption('all');
  await expect(numbers).toBeHidden();
  await expect(stamps).toHaveCount(3);
  await scope.selectOption('custom');
  await expect(numbers).toHaveValue('3, 1, 3');
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await upload.setInputFiles(exampleInput);
  await expect(numbers).toBeHidden();
  await scope.selectOption('custom');
  await expect(numbers).toHaveValue('');
});

test('a page selection that matches nothing points to Apply to and can be corrected', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'single.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()),
  });
  const scope = page.getByLabel('Apply to');
  await scope.selectOption('even');
  await page.locator('[data-wb-run]').click();
  await expect(scope).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-wb-error]')).toContainText('no even pages');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await scope.selectOption('all');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.locator('[data-header-stamp-preview] text')).toHaveText('CONFIDENTIAL');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('link', { name: /Download single-header-footer.pdf/ })).toBeVisible();
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 page updated');
});

test('formatting opens from the keyboard, updates the preview, and resets with the tool', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles(exampleInput);
  const header = page.getByRole('textbox', { name: 'Header', exact: true });
  const headerGroup = page.getByRole('region', { name: 'Header', exact: true });
  const footerGroup = page.getByRole('region', { name: 'Footer', exact: true });
  const formatting = headerGroup.locator('.stamp-format');
  const footerFormat = footerGroup.locator('.stamp-format');
  const headerAlignment = page.getByRole('radiogroup', { name: 'Header alignment' });
  const edgeDistance = headerGroup.getByLabel('Distance from edge', { exact: true });
  const textSize = headerGroup.getByLabel('Font size', { exact: true });
  const stamp = page.locator('[data-header-stamp-preview]').first();
  await formatting.locator('summary').press('Enter');
  await expect(formatting).toHaveAttribute('open', '');
  await headerAlignment.getByRole('radio', { name: 'Left' }).press('ArrowRight');
  await expect(headerAlignment.getByRole('radio', { name: 'Center' })).toBeChecked();
  await edgeDistance.selectOption('generous');
  await textSize.selectOption('large');
  await header.fill('Draft');
  await expect(page.getByText('5 / 64')).toBeVisible();
  await expect(stamp).toHaveAttribute('data-placement', 'top-center');
  await expect(stamp).toHaveAttribute('data-margin', 'generous');
  await expect(stamp).toHaveAttribute('data-stamp-size', 'large');
  await footerFormat.locator('summary').click();
  await footerGroup.getByLabel('Distance from edge', { exact: true }).selectOption('close');
  await footerGroup.getByLabel('Font size', { exact: true }).selectOption('small');
  await footerGroup.getByLabel('Text color', { exact: true }).selectOption('custom');
  await footerGroup.getByLabel('Custom color', { exact: true }).fill('#993322');
  await page.getByRole('textbox', { name: 'Footer', exact: true }).fill('Archive');
  const footerStamp = page.locator('[data-footer-stamp-preview]').first();
  await expect(footerStamp).toHaveAttribute('data-margin', 'close');
  await expect(footerStamp).toHaveAttribute('data-stamp-size', 'small');
  await expect(stamp).toHaveAttribute('data-margin', 'generous');
  await expect(stamp).toHaveAttribute('data-stamp-size', 'large');
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await expect(header).toBeHidden();
  await upload.setInputFiles(exampleInput);
  await expect(formatting).not.toHaveAttribute('open', '');
  await expect(footerFormat).not.toHaveAttribute('open', '');
  await formatting.locator('summary').click();
  await expect(headerAlignment.getByRole('radio', { name: 'Left' })).toBeChecked();
  await footerFormat.locator('summary').click();
  await expect(footerGroup.getByLabel('Custom color', { exact: true })).toHaveValue('#000000');
  await expect(footerGroup.getByLabel('Text color', { exact: true })).toHaveValue('#000000');
  await expect(footerGroup.getByLabel('Custom color', { exact: true })).toBeHidden();
  await expect(edgeDistance).toHaveValue('standard');
  await expect(textSize).toHaveValue('medium');
  await expect(page.getByText('12 / 64')).toBeVisible();
  await expect(stamp).toHaveAttribute('data-placement', 'top-left');
});

test('a non-PDF named .pdf is refused with the published message and no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/pdf-tools/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await page.getByRole('button', { name: /Add Header\/Footer/ }).click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toContainText('Could not read "notes.pdf" as an unlocked PDF.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
});

test('pdf-header-footer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-header-footer/');
    await expectPublicGuide(page);
    await expect(page.locator('.guide-tip')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('upload opens a two-pane workspace with a replaceable PDF preview', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/pdf-tools/pdf-header-footer/');
  const picker = page.locator('input[type=file]');
  await picker.setInputFiles(exampleInput);
  await expect(page).toHaveURL('/app/pdf-header-footer/');

  const preview = page.getByRole('region', { name: 'PDF preview' });
  const controls = page.getByRole('region', { name: 'Input controls' });
  await expect(preview.locator('canvas')).toHaveCount(3);
  const previewBox = (await preview.boundingBox())!;
  const controlsBox = (await controls.boundingBox())!;
  expect(previewBox.x + previewBox.width).toBeCloseTo(controlsBox.x, 0);
  expect(previewBox.width).toBeGreaterThan(controlsBox.width);

  const stamps = preview.locator('[data-header-stamp-preview] text');
  await controls.getByRole('textbox', { name: 'Header', exact: true }).fill('Draft for review');
  await expect(stamps).toHaveText(Array(3).fill('Draft for review'));
  await expect(preview.locator('[data-zoom-label]')).toHaveText('200%');
  await preview.getByRole('button', { name: 'Zoom in' }).click();
  await expect(preview.locator('[data-zoom-label]')).toHaveText('250%');
  await expect(stamps).toHaveText(Array(3).fill('Draft for review'));

  await controls.getByRole('button', { name: 'Add Header/Footer' }).click();
  const download = controls.getByRole('link', { name: 'Download agreement-input-header-footer.pdf' });
  await expect(download).toBeVisible();

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    preview.getByRole('button', { name: 'Upload again' }).click(),
  ]);
  await chooser.setFiles(exampleOutput);
  await expect(preview.getByText('agreement-confidential-header.pdf', { exact: true })).toBeVisible();
  await expect(stamps).toHaveText(Array(3).fill('Draft for review'));
  await expect(download).toHaveCount(0);

  await page.getByRole('button', { name: 'Reset tool' }).click();
  await expect(page).toHaveURL('/app/pdf-header-footer/');
  await expect(preview).toBeHidden();
  await expect(preview.locator('canvas')).toHaveCount(0);
  await expect(picker).toBeFocused();
  const upload = page.locator('.wb-shell[data-wb-stage="app-empty"]');
  await expect(upload).toHaveCSS('background-color', 'rgb(240, 242, 245)');
  await expect(controls).toHaveCSS('border-top-style', 'dashed');
  await expect(controls.locator('.hero-drop-icon')).toBeVisible();
  await expect(controls.getByText('Or drop a file here')).toHaveCSS('color', 'rgb(86, 100, 124)');

  const dataTransfer = await page.evaluateHandle(bytes => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], 'agreement-input.pdf', { type: 'application/pdf' }));
    return transfer;
  }, [...await readFile(exampleInput)]);
  await controls.dispatchEvent('dragover', { dataTransfer });
  await expect(controls).toHaveClass(/is-dragging/);
  await controls.dispatchEvent('drop', { dataTransfer });
  await dataTransfer.dispose();
  await expect(preview.locator('canvas')).toHaveCount(3);
});

test('the app stacks the PDF preview above the stamp controls on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/pdf-header-footer/');
  const preview = page.getByRole('region', { name: 'PDF preview' });
  await expect(preview).toBeHidden();
  await expect(page.locator('.wb-shell[data-wb-stage="app-empty"]')).toHaveCSS('background-color', 'rgb(240, 242, 245)');
  await expect(page.locator('.hero-drop-icon')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  await expect(preview.locator('canvas')).toHaveCount(3);

  const previewBox = (await preview.boundingBox())!;
  const controlsBox = (await page.getByRole('region', { name: 'Input controls' }).boundingBox())!;
  expect(controlsBox.y).toBeGreaterThanOrEqual(previewBox.y + previewBox.height);
  for (const summary of await page.locator('.stamp-format summary').all()) await summary.click();
  const footer = page.getByRole('region', { name: 'Footer', exact: true });
  const button = page.getByRole('button', { name: 'Add Header/Footer' });
  await footer.scrollIntoViewIfNeeded();
  const footerBox = (await footer.boundingBox())!;
  expect((await button.boundingBox())!.y).toBeGreaterThanOrEqual(footerBox.y + footerBox.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('stamp alignment uses joined segments and shared control and group radii', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  for (const summary of await page.locator('.stamp-format summary').all()) await summary.click();
  for (const width of [320, 390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Header', 'Footer']) {
      const group = page.getByRole('region', { name, exact: true });
      await expect(group).toHaveCSS('background-color', 'rgb(240, 242, 245)');
      await expect(group.getByRole('textbox')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      const align = (await group.getByRole('radiogroup').boundingBox())!;
      const style = (await group.locator('summary').boundingBox())!;
      expect(align.x + align.width).toBeLessThanOrEqual(style.x);
      // Measure both controls in one frame while the mobile viewport settles.
      const [size, color] = await group.evaluate(el =>
        ['Size', 'Palette'].map(suffix =>
          el.querySelector(`select[name$="${suffix}"]`)!.getBoundingClientRect().toJSON()
        )
      );
      expect(size.y).toBeCloseTo(color.y, 0);
      expect(size.x + size.width).toBeLessThan(color.x);
    }
  }
  for (const alignment of await page.getByRole('radiogroup').all()) {
    const segments = await alignment.getByRole('radio').all();
    expect(segments).toHaveLength(3);
    const boxes = await Promise.all(segments.map(segment => segment.boundingBox()));
    for (const [i, box] of boxes.entries()) {
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
      if (i) expect(box!.x).toBeCloseTo(boxes[i - 1]!.x + boxes[i - 1]!.width, 0);
    }
  }
  for (const group of await page.locator('[data-stamp-group]').all()) await expect(group).toHaveCSS('border-radius', '12px');
  const controls = page.locator('.converter-panel').locator('input[type=text], select, summary, [data-wb-run]');
  for (const control of await controls.all()) await expect(control).toHaveCSS('border-radius', '8px');
});

test('zoomed PDF pages can be panned to both edges', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const preview = page.getByRole('region', { name: 'PDF preview' });
  const pages = preview.locator('.preview-pages');
  await expect(pages.locator('canvas')).toHaveCount(3);
  await expect(preview.locator('[data-zoom-label]')).toHaveText('200%');
  const zoom = preview.getByRole('button', { name: 'Zoom in' });
  await zoom.click();
  await expect(preview.locator('[data-zoom-label]')).toHaveText('250%');
  await zoom.click();
  await expect(preview.locator('[data-zoom-label]')).toHaveText('300%');

  const paper = pages.locator('.preview-paper').first();
  const paperBox = (await paper.boundingBox())!;
  const pagesBox = (await pages.boundingBox())!;
  expect(paperBox.width).toBeGreaterThan(pagesBox.width);
  expect(paperBox.x).toBeGreaterThanOrEqual(pagesBox.x);

  const scrollLeft = () => pages.evaluate(el => el.scrollLeft);
  const left = pagesBox.x + 30;
  const right = pagesBox.x + pagesBox.width - 30;
  const y = paperBox.y + 60;
  const drag = async (from: number, to: number) => {
    await page.mouse.move(from, y);
    await page.mouse.down();
    await page.mouse.move(to, y, { steps: 6 });
    await page.mouse.up();
  };
  const maxScroll = await pages.evaluate(el => el.scrollWidth - el.clientWidth);
  expect(maxScroll).toBeGreaterThan(0);
  await drag(right, left);
  await expect.poll(scrollLeft).toBe(maxScroll);
  const pannedPaperBox = (await paper.boundingBox())!;
  expect(pannedPaperBox.x + pannedPaperBox.width).toBeLessThanOrEqual(pagesBox.x + pagesBox.width);
  await drag(left, right);
  await expect.poll(scrollLeft).toBe(0);

  if (!isMobile) {
    await page.mouse.wheel(1600, 0);
    await expect.poll(scrollLeft).toBe(maxScroll);
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, -1600);
    await page.keyboard.up('Shift');
    await expect.poll(scrollLeft).toBe(0);
  }
});

test('custom edge distance exports and offers the next tools after a successful run', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  await page.getByRole('textbox', { name: 'Header', exact: true }).fill('DRAFT');
  const header = page.getByRole('region', { name: 'Header', exact: true });
  const formatting = header.locator('.stamp-format summary');
  await formatting.click();
  const edgeDistance = header.getByLabel('Distance from edge', { exact: true });
  await edgeDistance.selectOption('close');
  await formatting.click();
  await expect(edgeDistance).toBeHidden();
  const downloadLink = page.getByRole('link', { name: /Download .*\.pdf/ });
  await page.getByRole('button', { name: /Add Header\/Footer/ }).click();
  await expect(page.locator('[data-compress-continue]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Continue in Number pages' })).toBeVisible();
  await expect(downloadLink).toBeVisible({ timeout: 60_000 });
  const combined = await readPlaced((await download(page, downloadLink)).bytes);
  expect(stampOn(combined[0]!, 'DRAFT').x).toBeCloseTo(12, 1);
});

test('PDF workbench result shows inline Export As, Print, and Delete actions and resets cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  await page.getByRole('button', { name: /Add Header\/Footer/ }).click();
  const row = page.locator('.wb-pdf-result .editor-secondary-row');
  await expect(row).toBeVisible({ timeout: 60_000 });
  const exportBtn = row.getByRole('button', { name: 'Export As', exact: true });
  const printBtn = row.getByRole('button', { name: /^Print result/ });
  const deleteBtn = row.getByRole('button', { name: 'Delete result', exact: true });
  await expect(exportBtn).toBeVisible();
  await expect(printBtn).toBeVisible();
  await expect(deleteBtn).toBeVisible();
  await exportBtn.click();
  await expect(row.getByRole('menuitem', { name: 'Image (.jpg)' })).toBeVisible();
  await expect(row.getByRole('menuitem', { name: 'Image (.png)' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await deleteBtn.click();
  await expect(row).toBeHidden();
  await expect(page.getByRole('region', { name: 'PDF preview' })).toBeHidden();
});

test('pdf-bates and pdf-add-date render live SVG stamp previews that update as the user types', async ({ page }) => {
  await page.goto('/app/pdf-bates/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const batesStamps = page.locator('[data-bates-stamp-preview] text');
  await expect(batesStamps).toHaveText(['DOC-00001', 'DOC-00002', 'DOC-00003']);
  await page.getByRole('textbox', { name: 'Bates prefix', exact: true }).fill('EXH');
  await expect(batesStamps).toHaveText(['EXH-00001', 'EXH-00002', 'EXH-00003']);
  await page.getByRole('button', { name: 'Stamp Bates Numbers' }).click();
  await expect(page.locator('.wb-pdf-result .editor-secondary-row')).toBeVisible({ timeout: 60_000 });

  await page.goto('/app/pdf-add-date/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const dateStamps = page.locator('[data-date-stamp-preview] text');
  await expect(dateStamps).toHaveCount(3);
  await expect(dateStamps.first()).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
  await page.getByRole('textbox', { name: 'Date label', exact: true }).fill('2026-12-31');
  await expect(dateStamps).toHaveText(['2026-12-31', '2026-12-31', '2026-12-31']);
});

test('app workspace for pdf-header-footer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hf-section')).toHaveCount(0);
});
