import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Probe fixtures (see .scratch/pdf-header-footer-probe/probe.mjs, mirroring the
// pdf-header-footer branch in src/tools/suite/pdf-workbench-suite.ts):
// a generated 3-page 612 x 792 pt PDF (1,527 bytes). agreement-confidential-header.pdf
// beside it is the probe output for the default label CONFIDENTIAL: 2,313 bytes,
// stamps at x = 48 pt, y = 764 pt (height - 28) on every page.
const exampleInput = fileURLToPath(new URL('./fixtures/examples/pdf-header-footer/agreement-input.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('./fixtures/examples/pdf-header-footer/agreement-confidential-header.pdf', import.meta.url));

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

async function runAndDownload(page: Page) {
  const link = page.getByRole('link', { name: 'Download agreement-input-header-footer.pdf', exact: true });
  await expect(link).toHaveCount(0);
  const run = page.getByRole('button', { name: /Add Header\/Footer/ });
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Stamped 3 page(s).', { timeout: 60_000 });
  await expect(run).toBeEnabled();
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
  await expect(page.getByLabel('Header label', { exact: true })).toHaveValue('CONFIDENTIAL');
  const stamp = page.locator('[data-header-stamp-preview] text');
  await expect(stamp).toHaveText(Array(3).fill('CONFIDENTIAL'));
  await expect(stamp.first()).toHaveAttribute('x', '48');
  await expect(stamp.first()).toHaveAttribute('y', '28');
  const run = page.getByRole('button', { name: /Add Header\/Footer/ });
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Stamped 3 page(s).', { timeout: 60_000 });
  await expect(run).toBeEnabled();
  const defaults = await download(page, page.getByRole('link', { name: 'Download agreement-input-header-footer.pdf', exact: true }));
  expect(defaults.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(defaults.bytes), 'CONFIDENTIAL');

  // Custom label: same fixed spot, new text on all three pages.
  const customLabel = 'ACME Legal - Confidential Draft 2026';
  await page.getByLabel('Header label', { exact: true }).fill(customLabel);
  await expect(stamp).toHaveText(Array(3).fill(customLabel));
  const custom = await runAndDownload(page);
  expect(custom.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(custom.bytes), customLabel);

  // Cleared field: the processor falls back to DOC.
  await page.getByLabel('Header label', { exact: true }).fill('');
  await expect(stamp).toHaveText(Array(3).fill('DOC'));
  const emptied = await runAndDownload(page);
  expect(emptied.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(emptied.bytes), 'DOC');
});

test('pdf-header-footer previews and exports an optional footer on every page', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const header = page.getByLabel('Header label', { exact: true });
  const footer = page.getByLabel('Footer label', { exact: true });
  const headerStamps = page.locator('[data-header-stamp-preview] text');
  const footerStamps = page.locator('[data-footer-stamp-preview] text');
  await expect(headerStamps).toHaveText(Array(3).fill('CONFIDENTIAL'));
  await expect(footerStamps).toHaveCount(0);

  await footer.fill('Internal review copy');
  await expect(footerStamps).toHaveText(Array(3).fill('Internal review copy'));
  await expect(footerStamps.first()).toHaveAttribute('x', '48');
  await expect(footerStamps.first()).toHaveAttribute('y', '764');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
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

test('a non-PDF named .pdf is refused with the published message and no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/pdf-tools/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await page.getByRole('button', { name: /Add Header\/Footer/ }).click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Could not read "notes.pdf" as an unlocked PDF.');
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
  await controls.getByLabel('Header label').fill('Draft for review');
  await expect(stamps).toHaveText(Array(3).fill('Draft for review'));
  await preview.getByRole('button', { name: 'Zoom in' }).click();
  await expect(preview.locator('[data-zoom-label]')).toHaveText('125%');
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
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('zoomed PDF pages can be panned to both edges', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/app/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);
  const preview = page.getByRole('region', { name: 'PDF preview' });
  const pages = preview.locator('.preview-pages');
  await expect(pages.locator('canvas')).toHaveCount(3);
  const zoom = preview.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 5; i += 1) await zoom.click();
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

test('app workspace for pdf-header-footer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hf-section')).toHaveCount(0);
});
