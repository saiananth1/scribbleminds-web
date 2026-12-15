import { expectPublicGuide } from './public-guide';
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

test('pdf-to-word landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-to-word/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Provider tools are noindex with no canonical/structured data until
  // OFFICE_CONVERT_API_KEY + provider URL are set (src/tools/tool-seo.ts).
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.getByRole('heading', { name: 'Convert PDF to Word', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'current-state', 'upload-cleanup', 'worked-example', 'layout-limits', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide itself carries no banned trust phrases and no sample downloads.
  // (Scoped to .pw-guide: workspace chrome and definition copy outside this
  // section are not part of this landing copy.) Detail stays in closed <details>.
  // The upload disclosure is required, honest copy for this server tool and is
  // asserted positively below.
  const guideText = (await page.locator('.pw-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'never uploaded',
    'not uploaded',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.pw-guide a[href^="/examples/"], .pw-guide [href$=".pdf"], .pw-guide [href$=".docx"]')).toHaveCount(0);
  await expect(page.locator('.pw-technical:not([open])')).toHaveCount(7);
  await expect(page.locator('.pw-technical[open]')).toHaveCount(0);

  // Steps quote the real controls and carry the required upload disclosure.
  const steps = page.locator('.pw-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('PDF (.pdf) · 1 file · 10 MB per file');
  await expect(steps).toContainText('Export to editable Word');
  await expect(steps).toContainText('Upload and convert');
  await expect(steps).toContainText('Download Word file');
  await expect(page.locator('section[aria-labelledby="convert-steps"] a[href="/pdf-tools/word-to-pdf/"]')).toBeVisible();

  // Current state is stated plainly with the published unavailable message verbatim.
  const currentState = page.locator('section[aria-labelledby="current-state"]');
  await expect(currentState).toContainText('not configured on this server yet');
  await expect(currentState).toContainText(UNAVAILABLE);
  await expect(currentState).toContainText('Retry conversion');
  await expect(currentState).toContainText('no download link appears');

  // Upload/cleanup facts match the coded disclosure and sweep.
  const cleanup = page.locator('section[aria-labelledby="upload-cleanup"]');
  await expect(cleanup).toContainText(DISCLOSURE);
  await expect(cleanup).toContainText('scripts/cleanup-office-jobs.mjs');
  await expect(cleanup).toContainText('24 hours');
  await expect(cleanup).toContainText('2 hours');

  // The published fixture really is the deterministic probe PDF, with the
  // one-page structure the worked example describes.
  const publishedPdf = await readFile(examplePdf);
  expect(publishedPdf.length).toBe(2021);
  expect(publishedPdf.subarray(0, 5).toString()).toBe('%PDF-');
  const fixtureDoc = await PDFDocument.load(publishedPdf);
  expect(fixtureDoc.getPageCount()).toBe(1);
  const fixturePages = await readPdfPages(publishedPdf);
  expect(fixturePages).toHaveLength(1);
  expect(fixturePages[0]).toContain('Scribbleminds PDF to Word Notes');
  expect(fixturePages[0]).toContain('Summary line for the pdf to word export check.');
  expect(fixturePages[0]).toContain('First export item');
  expect(fixturePages[0]).toContain('Second export item');

  // Worked example names the fixture's proven parts and the honest replay outcome.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('2,021-byte');
  await expect(example).toContainText('Scribbleminds PDF to Word Notes');
  await expect(example).toContainText('Summary line for the pdf to word export check.');
  await expect(example).toContainText('Second export item');
  await expect(example).toContainText('%PDF-');
  await expect(example).toContainText('unavailable message above with no download');

  // Requirements carry the verified caps: .pdf only, 1 file, 10 MB, unlocked,
  // %PDF- magic, same-stem .docx naming on configured servers, OCR-first for scans.
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('PDF (.pdf) · 1 file · 10 MB per file');
  await expect(requirements).toContainText('10 MB (10 × 1,024 × 1,024 bytes)');
  await expect(requirements).toContainText('No separate page cap');
  await expect(requirements).toContainText('%PDF-');
  await expect(requirements).toContainText('my.notes.docx');
  await expect(requirements).toContainText('no output file');
  await expect(page.locator('section[aria-labelledby="layout-limits"]')).toContainText(
    'complex layouts, charts, and fonts may differ',
  );
  await expect(page.locator('section[aria-labelledby="layout-limits"] a[href="/pdf-tools/pdf-ocr/"]')).toBeVisible();

  // Failure messages are quoted verbatim from the server/client code, inside the
  // closed <details> entries (read via textContent: closed details are not rendered).
  const failuresText = (await page.locator('section[aria-labelledby="if-it-fails"]').textContent())!;
  for (const message of [
    UNAVAILABLE,
    'Conversions are busy right now. Try again in a moment.',
    'Conversion is unavailable right now. Try again later.',
    'Choose a PDF file (.pdf).',
    'exceeds the 10 MB limit. Choose a smaller file.',
    'This file is not a valid PDF. Choose an unlocked .pdf file.',
    'The conversion was interrupted before it finished. You can retry this job without uploading again.',
    'This job has used all of its retries. Upload the file again to start over.',
    'The uploaded file has already been cleaned up. Upload the file again to start over.',
    'Unknown conversion job.',
  ]) {
    expect(failuresText).toContain(message);
  }

  // Provider tools carry no structured data while unconfigured (tool-seo.ts):
  // visible FAQs render, but no FAQPage JSON-LD is emitted.
  await expect(page.locator('.faq-item summary').first()).toBeVisible();
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);

  expect(uploads).toEqual([]);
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
