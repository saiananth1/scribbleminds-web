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

function watchFileTraffic(page: Page) {
  const unexpected: string[] = [];
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const viteClient = url.pathname === '/@vite/client' && !url.search;
    const workerModule = url.pathname === '/node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs';
    const asset = viteClient || /^\/_astro\/[\w.-]+\.(?:mjs|js|woff2)$/.test(url.pathname)
      || /^\/pdf-assets\/(?:cmaps|iccs|standard_fonts|wasm)\/[\w.-]+$/.test(url.pathname)
      || /^\/(?:@id\/__x00__|@vite\/|src\/tools\/|node_modules\/|@fs\/).+\.(?:js|mjs|ts|astro|woff2)$/.test(url.pathname);
    const query = [...url.searchParams].every(([name, value]) => ((name === 'import' || (workerModule && name === 'url')) && !value)
      || (name === 't' && /^\d+$/.test(value)) || (name === 'v' && /^[a-f0-9]{8}$/.test(value)));
    if (url.origin !== origin || request.method() !== 'GET' || request.postData() || !asset || !query) {
      unexpected.push(`${request.method()} ${request.url()}`);
    }
  });
  return unexpected;
}

test('merge lists per-file page counts and combined totals before merging', async ({ page }) => {
  await page.goto('/pdf-tools/merge-pdf/');
  await pick(page, 'Choose PDFs', [
    await sourcePdf('two.pdf', ['Alpha', 'Beta']),
    await sourcePdf('one.pdf', ['Gamma']),
  ]);
  const list = page.getByRole('list', { name: 'File order' });
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(list.locator('[data-grip]').first()).toHaveText('⠿');
  await expect(list.locator('[data-merge-caption]').first()).toHaveText(/two\.pdf.*2 pages/);
  await expect(list.getByText(/two\.pdf.*2 pages/)).toBeVisible();
  await expect(list.getByText(/one\.pdf.*1 page(?!s)/)).toBeVisible();
  await expect(page.locator('[data-status]')).toContainText('2 files · 3 of 100 pages');
  await expect(page.locator('[data-status]')).toContainText('of 50 MB');
});

test('merge states its PDF-only scope and links onward after merging', async ({ page }) => {
  await page.goto('/pdf-tools/merge-pdf/');
  await expect(page.locator('.tool-marketing-stack').getByText(/2–12 unlocked PDFs/)).toBeVisible();
  await pick(page, 'Choose PDFs', [
    await sourcePdf('first.pdf', ['Alpha', 'Beta']),
    await sourcePdf('second.pdf', ['Gamma']),
  ]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('merged.pdf');
  expect(await readTexts(result.bytes)).toEqual(['Alpha', 'Beta', 'Gamma']);
  await expect(page.getByText('Need page-level changes?')).toBeVisible();
  const downloads = page.getByRole('region', { name: 'Downloads' });
  await expect(downloads.getByRole('link', { name: 'Reorder pages' })).toHaveAttribute('href', '/pdf-tools/organize-pdf/');
  await expect(downloads.getByRole('link', { name: 'Split PDF' })).toHaveAttribute('href', '/pdf-tools/split-pdf/');
  await expect(downloads.getByRole('link', { name: 'Compress PDF' })).toHaveAttribute('href', '/pdf-tools/compress-pdf/');
});

test('merge result links stay in the app on the app route', async ({ page }) => {
  await page.goto('/app/merge-pdf/');
  await pick(page, 'Choose PDFs', [
    await sourcePdf('first.pdf', ['Alpha']),
    await sourcePdf('second.pdf', ['Beta']),
  ]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reorder pages' })).toHaveAttribute('href', '/app/organize-pdf/');
});

test('organize can reset to the original page order', async ({ page }) => {
  await page.goto('/pdf-tools/organize-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const requests = watchFileTraffic(page);
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', ['Alpha', 'Beta', 'Gamma'])]);
  const reset = page.getByRole('button', { name: 'Reset pages to original order' });
  await expect(reset).toBeDisabled();
  await page.getByRole('button', { name: 'Move page 3 up' }).press('Enter');
  await page.getByRole('button', { name: 'Move page 3 up' }).press('Enter');
  await expect(reset).toBeEnabled();
  await reset.click();
  await expect(page.locator('[data-status]')).toContainText('Page order reset to the original sequence.');
  await expect(reset).toBeDisabled();
  await page.getByRole('button', { name: /Save page order/ }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(await readTexts(result.bytes)).toEqual(['Alpha', 'Beta', 'Gamma']);
  expect(requests).toEqual([]);
});

test('organize preview navigation keeps the matching row in view', async ({ page }) => {
  await page.goto('/app/organize-pdf/');
  const labels = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', labels)]);
  await expect(page.locator('[data-preview-drawer]')).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { __scrolled: string[] }).__scrolled = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, ...args: Parameters<typeof original>) {
      (window as unknown as { __scrolled: string[] }).__scrolled.push(this.textContent ?? '');
      return original.apply(this, args);
    };
  });
  await page.getByRole('button', { name: 'Preview page 2' }).click();
  await expect(page.locator('[data-list] > li[data-current]')).toContainText('Page 2');
  const scrolled = await page.evaluate(() => (window as unknown as { __scrolled: string[] }).__scrolled);
  expect(scrolled.some((text) => text.includes('Page 2'))).toBe(true);
});

test('organize shows a targeted error for password-protected PDFs', async ({ page }) => {
  await page.goto('/pdf-tools/organize-pdf/');
  const encrypted = await readFile(new URL('./fixtures/protected.pdf', import.meta.url));
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles([{ name: 'locked.pdf', mimeType: 'application/pdf', buffer: encrypted }]);
  await expect(page.getByRole('alert')).toHaveText('This PDF is password-protected. Unlock it first, then try again.');
  await expect(page.locator('[data-list] > li')).toHaveCount(0);
});

test('organize result offers start-over and companion page tools', async ({ page }) => {
  await page.goto('/pdf-tools/organize-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', ['Alpha', 'Beta', 'Gamma'])]);
  await page.getByRole('button', { name: 'Move page 3 up' }).click();
  await page.getByRole('button', { name: /Save page order/ }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start over' })).toBeVisible();
  await expect(page.getByText('Need changes?')).toBeVisible();
  const downloads = page.getByRole('region', { name: 'Downloads' });
  await expect(downloads.getByRole('link', { name: 'Delete pages' })).toHaveAttribute('href', '/pdf-tools/delete-pdf-pages/');
  await expect(downloads.getByRole('link', { name: 'Rotate pages' })).toHaveAttribute('href', '/pdf-tools/rotate-pdf-pages/');
  await expect(downloads.getByRole('link', { name: 'Extract pages' })).toHaveAttribute('href', '/pdf-tools/extract-pdf-pages/');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeFocused();
});

test('organize rows expose a drag grip and reflow at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/organize-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', ['Alpha', 'Beta'])]);
  const grip = page.locator('[data-list] > li [data-grip]').first();
  await expect(grip).toBeVisible();
  await expect(grip).toHaveAttribute('aria-hidden', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
