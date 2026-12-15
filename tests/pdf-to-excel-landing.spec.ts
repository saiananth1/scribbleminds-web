import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Test fixture: tests/fixtures/examples/pdf-to-excel/export.pdf, a 1,064-byte
// deterministic text PDF generated with pdf-lib (see
// .scratch/pdf-to-excel-probe/make-fixture.mjs; two saves byte-identical).
// No downloadable example lives beside it: there is no sample download on this
// page, so the landing claims only what the definition and server code prove.
// The converter is NOT configured on this server (no OFFICE_CONVERT_API_KEY),
// so the live replay below asserts the honest unconfigured stop, verbatim.
// Serial: the server direction enforces a small concurrent-job cap.
test.describe.configure({ mode: 'serial' });

const fixturePdf = fileURLToPath(new URL('./fixtures/examples/pdf-to-excel/export.pdf', import.meta.url));
const UNCONFIGURED_MESSAGE = 'PDF to Excel conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.';

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

test('pdf-to-excel landing presents the guide without sample files and discloses the server state', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-to-excel/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // No canonical/JSON-LD assertion: src/tools/tool-seo.ts makes provider tools
  // noindex with no structured data until OFFICE_CONVERT_API_KEY + provider URL
  // are set, and this suite runs without a provider.
  await expect(page.getByRole('heading', { name: 'Convert PDF to Excel', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'upload-retention', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide itself carries no trust phrases and no sample downloads. (Scoped
  // to .pe-guide: the workspace chrome and definition copy outside this section
  // are not part of this landing copy.) Detail stays in closed <details>.
  const guideText = (await page.locator('.pe-guide').textContent())!.toLowerCase();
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
  await expect(page.locator('.pe-guide a[href^="/examples/"], .pe-guide [href$=".pdf"], .pe-guide [href$=".xlsx"]')).toHaveCount(0);
  await expect(page.locator('.pe-technical:not([open])')).toHaveCount(6);
  await expect(page.locator('.pe-technical[open]')).toHaveCount(0);

  // The published fixture really is the deterministic probe PDF: PDF magic,
  // exact byte length recorded by the probe.
  const fixture = await readFile(fixturePdf);
  expect(fixture.length).toBe(1064);
  expect(fixture.subarray(0, 5).toString()).toBe('%PDF-');

  // Steps quote the real controls and state the unconfigured stop plainly.
  const steps = page.locator('.pe-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('PDF (.pdf) · 1 file · 10 MB per file');
  await expect(steps).toContainText('Upload and convert');
  await expect(steps).toContainText('not configured on this server yet');
  await expect(steps).toContainText(UNCONFIGURED_MESSAGE);
  await expect(steps).toContainText('Retry conversion');
  await expect(steps).toContainText('Download Excel file');

  // Essential upload disclosure is prominent, verbatim from the workspace notice.
  const retention = page.locator('section[aria-labelledby="upload-retention"]');
  await expect(steps).toContainText('This uploads your file to Scribbleminds for a conversion service to process.');
  await expect(retention).toContainText('removed by scheduled cleanup');
  await expect(retention).toContainText('kept temporarily only while the job runs');

  // Requirements carry the verified caps and the editable-rebuild limitation
  // from the definition.
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('One unlocked');
  await expect(requirements).toContainText('10 MB (10 × 1,024 × 1,024 bytes)');
  await expect(requirements).toContainText('%PDF-');
  await expect(requirements).toContainText('Scanned pages need searchable text first');
  await expect(requirements).toContainText('Editable export rebuilds workbook structure, so complex layouts, charts, and fonts may differ from the PDF');
  await expect(requirements).toContainText('export.xlsx');

  // Failure messages are quoted verbatim from the code, inside the closed
  // <details> entries (read via textContent: closed details are not rendered).
  const failuresText = (await page.locator('section[aria-labelledby="if-it-fails"]').textContent())!;
  for (const message of [
    UNCONFIGURED_MESSAGE,
    'This file is not a valid PDF. Choose an unlocked .pdf file.',
    'exceeds the 10 MB limit. Choose a smaller file.',
    'Choose a PDF file (.pdf).',
    'The conversion was interrupted before it finished. You can retry this job without uploading again.',
    'Conversion is unavailable right now. Try again later.',
    'Unknown conversion job.',
  ]) {
    expect(failuresText).toContain(message);
  }

  expect(uploads).toEqual([]);
});

test('pdf-to-excel fixture runs through the real controls and ends at the unconfigured stop with no download', async ({ page }) => {
  test.setTimeout(120_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/office-jobs')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/pdf-to-excel/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeHidden();

  await choose(page, 'export.pdf', await readFile(fixturePdf), 'application/pdf');
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeVisible();
  const disclosure = page.locator('[data-pdf-to-excel-workspace] [data-disclosure]');
  await expect(disclosure).toContainText('uploads your file');
  await expect(disclosure).toContainText('temporarily');
  // Selecting a file must not upload anything; only the explicit action does.
  expect(apiTraffic).toEqual([]);

  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: UNCONFIGURED_MESSAGE })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Retry conversion', exact: true })).toBeVisible();
  await expect(page.locator('[data-result]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
  expect(apiTraffic.length).toBeGreaterThan(0);
});

test('pdf-to-excel refusal paths: wrong type, oversize and bad bytes are refused at pick time', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/pdf-to-excel/');

  // Wrong extension refused at pick time with the client validator's message.
  await choose(page, 'notes.txt', Buffer.from('plain text is not a pdf'), 'text/plain');
  await expect(page.locator('[data-pick-error]').filter({ hasText: 'Choose a PDF file (.pdf).' })).toBeVisible();
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeHidden();

  // Over the 10 MB cap refused at pick time (server applies the same cap).
  await page.goto('/pdf-tools/pdf-to-excel/');
  await choose(page, 'big.pdf', Buffer.alloc(11 * 1024 * 1024, 0), 'application/pdf');
  await expect(page.locator('[data-pick-error]').filter({ hasText: 'exceeds the 10 MB limit' })).toBeVisible();
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeHidden();

  // Bytes without the %PDF- signature, named .pdf, refused at pick time.
  await page.goto('/pdf-tools/pdf-to-excel/');
  await choose(page, 'fake.pdf', Buffer.from('not a pdf at all'), 'application/pdf');
  await expect(page.locator('[data-pick-error]').filter({ hasText: 'This file is not a valid PDF. Choose an unlocked .pdf file.' })).toBeVisible();
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeHidden();

  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
  expect(posts).toEqual([]);
  // Dropped as unreachable from the UI: password-locked PDFs pass the pick-time
  // %PDF- magic check (no client password check exists in the code), and the
  // server probed 429/503 cap messages cannot be produced deterministically
  // from a single browser test.
});

test('pdf-to-excel landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-to-excel/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-to-excel stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-to-excel/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pe-guide')).toHaveCount(0);
});
