import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Test fixture: tests/fixtures/examples/pdf-to-word/notes.pdf (2,021 bytes, 1 page),
// built deterministically by .scratch/pdf-to-word-probe/probe.mjs — heading, one
// paragraph line and two list lines. No downloadable example lives beside it: there
// is no downloadable example on this page, so the landing claims only what the
// fixture proves (see the worked-example section) and the live replay below re-runs
// the real controls. The converter is NOT configured on this server (no provider
// key in src/office/server/jobs.ts), so the honest terminal state is the verbatim
// unavailable message with no download — never a fabricated .docx.
// Serial: the server direction enforces a small concurrent-job cap.
test.describe.configure({ mode: 'serial' });

const examplePdf = fileURLToPath(new URL('./fixtures/examples/pdf-to-word/notes.pdf', import.meta.url));

// Verbatim from src/office/server/jobs.ts directionConfigs['pdf-to-word'].unconfigured.
const UNAVAILABLE =
  'PDF to Word conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.';

// Verbatim disclosure from workspace.astro [data-disclosure].
const DISCLOSURE =
  'Only when you select Upload and convert';

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Independent pdf.js verification (same approach as tests/office-suite.spec.ts).
async function readPdfPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  let done = false;
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

test('pdf-to-word landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/pdf-to-word/');
});

test('pdf-to-word fixture runs through the real controls to the verbatim unavailable message with no download', async ({ page }) => {
  test.setTimeout(120_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/office-jobs')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/pdf-to-word/');
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeHidden();

  await choose(page, 'notes.pdf', await readFile(examplePdf), 'application/pdf');
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeVisible();
  // The workspace panel carries the long disclosure form; the guide section uses DISCLOSURE above.
  await expect(page.locator('[data-pdf-to-word-workspace] [data-disclosure]')).toContainText(
    'This uploads your file to Scribbleminds for a conversion service to process.',
  );
  await expect(page.locator('[data-selection]')).toContainText('notes.pdf');
  await expect(page.locator('[data-selection]')).toContainText('uploads only when you choose Upload and convert.');
  // Selecting the file must not upload anything; only the explicit action does.
  expect(apiTraffic).toEqual([]);

  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  // Scoped to the workspace alert: the guide itself quotes the same message.
  await expect(
    page.locator('[data-pdf-to-word-workspace]').getByRole('alert').filter({ hasText: UNAVAILABLE }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-status]')).toHaveText('Conversion failed.');
  await expect(page.locator('[data-result]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
  // Retryable unconfigured failure keeps the upload for a later retry.
  await expect(page.getByRole('button', { name: 'Retry conversion', exact: true })).toBeVisible();
  expect(apiTraffic.length).toBeGreaterThan(0);
  expect(apiTraffic[0]).toBe('POST /api/office-jobs/');
});

test('pdf-to-word refusal paths: wrong type, oversize and non-PDF bytes produce no upload and no download', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });

  // Wrong type is refused at pick time by the client validator, before any upload.
  await page.goto('/pdf-tools/pdf-to-word/');
  await choose(page, 'notes.txt', Buffer.from('plain text is not a pdf file'), 'text/plain');
  await expect(page.locator('[data-pick-error]').filter({ hasText: 'Choose a PDF file (.pdf).' })).toBeVisible();
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await page.goto('/pdf-tools/pdf-to-word/');
  await choose(page, 'big.pdf', Buffer.alloc(11 * 1024 * 1024, 0), 'application/pdf');
  await expect(page.locator('[data-pick-error]').filter({ hasText: /exceeds the 10 MB limit/ })).toBeVisible();
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);

  // Bytes that fail the %PDF- magic check, named .pdf, are refused at pick time too.
  await page.goto('/pdf-tools/pdf-to-word/');
  await choose(page, 'fake.pdf', Buffer.from('not a pdf at all'), 'application/pdf');
  await expect(page.locator('[data-pick-error]').filter({ hasText: 'This file is not a valid PDF. Choose an unlocked .pdf file.' })).toBeVisible();
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);

  expect(posts).toEqual([]);
});

test('pdf-to-word landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-to-word/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-to-word stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-to-word/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pw-guide')).toHaveCount(0);
});
