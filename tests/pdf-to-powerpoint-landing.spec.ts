import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Test fixture: tests/fixtures/examples/pdf-to-powerpoint/slides.pdf
// (1,626 bytes, 3 pages at 612 x 792 pt, generated with pdf-lib; see
// .scratch/pdf-to-powerpoint-probe/). On this server the converter is not
// configured, so the live replay ends with the verbatim unavailable message
// and offers no download — the same honest-failure contract asserted by
// tests/office-suite.spec.ts for this direction.
// Serial: live jobs share the server's two-concurrent-job cap.
test.describe.configure({ mode: 'serial' });

const examplePdf = fileURLToPath(
  new URL('./fixtures/examples/pdf-to-powerpoint/slides.pdf', import.meta.url),
);
const UNCONFIGURED =
  'PDF to PowerPoint conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.';
const DISCLOSURE =
  'This tool uploads your file to Scribbleminds for conversion.';

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

async function pdfPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    const sizes: Array<[number, number]> = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      sizes.push([viewport.width, viewport.height]);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    return { pages, sizes };
  } finally {
    await task.destroy();
  }
}

test('pdf-to-powerpoint landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-to-powerpoint/');
});

test('pdf-to-powerpoint live replay: PDF -> Upload and convert -> verbatim unavailable, no download', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/office-jobs')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/pdf-to-powerpoint/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-pdf-to-powerpoint-workspace]')).toBeHidden();

  await page.locator('input[type=file]').first().setInputFiles(examplePdf);
  await expect(page.locator('[data-pdf-to-powerpoint-workspace]')).toBeVisible();
  await expect(page.locator('[data-selection]')).toContainText('slides.pdf');
  await expect(page.locator('[data-selection]')).toContainText('uploads only when you choose Upload and convert.');
  // The workspace panel carries the long disclosure form (the guide quotes the short one).
  await expect(page.locator('[data-disclosure]')).toContainText(
    'This uploads your file to Scribbleminds for a conversion service to process.',
  );
  // Selecting the file must not upload anything; only the explicit action does.
  expect(apiTraffic).toEqual([]);

  const errorText = page.locator('[data-pdf-to-powerpoint-workspace] [data-error]');
  let terminal = '';
  for (let attempt = 0; attempt < 3 && terminal !== UNCONFIGURED; attempt += 1) {
    await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
    await expect(errorText).toBeVisible({ timeout: 90_000 });
    terminal = ((await errorText.textContent()) ?? '').trim();
    // A busy refusal before job creation leaves Upload visible; click again.
    // Any other terminal text also loops, then the exact assertion below fails
    // with the real diff instead of a timeout.
  }
  expect(terminal).toBe(UNCONFIGURED);
  await expect(page.getByRole('button', { name: 'Retry conversion', exact: true })).toBeVisible();
  await expect(page.locator('[data-pdf-to-powerpoint-workspace] [data-result]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download PowerPoint file/ })).toBeHidden();
  expect(apiTraffic.length).toBeGreaterThan(0);
});

test('pdf-to-powerpoint refusal paths: wrong type, empty, oversize and invalid PDF upload nothing', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/office-jobs')) posts.push(request.url());
  });
  const pickError = page.locator('[data-pick-error]');
  const workspace = page.locator('[data-pdf-to-powerpoint-workspace]');

  await page.goto('/pdf-tools/pdf-to-powerpoint/');
  await choose(page, 'notes.txt', Buffer.from('%PDF-1.7 not really chosen as pdf'), 'text/plain');
  await expect(pickError).toHaveText('Choose a PDF file (.pdf).');
  await expect(workspace).toBeHidden();

  await page.goto('/pdf-tools/pdf-to-powerpoint/');
  await choose(page, 'empty.pdf', Buffer.alloc(0), 'application/pdf');
  await expect(pickError).toHaveText('"empty.pdf" is empty. Choose a file that contains data.');
  await expect(workspace).toBeHidden();

  await page.goto('/pdf-tools/pdf-to-powerpoint/');
  await choose(page, 'big.pdf', Buffer.alloc(11 * 1024 * 1024, 0), 'application/pdf');
  await expect(pickError).toHaveText('"big.pdf" exceeds the 10 MB limit. Choose a smaller file.');
  await expect(workspace).toBeHidden();

  await page.goto('/pdf-tools/pdf-to-powerpoint/');
  await choose(page, 'fake.pdf', Buffer.from('not a pdf at all, just text bytes'), 'application/pdf');
  await expect(pickError).toHaveText('This file is not a valid PDF. Choose an unlocked .pdf file.');
  await expect(workspace).toBeHidden();

  expect(posts).toEqual([]);
});

test('pdf-to-powerpoint landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-to-powerpoint/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-to-powerpoint stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-to-powerpoint/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ppt-guide')).toHaveCount(0);
});
