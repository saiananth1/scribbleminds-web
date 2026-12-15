import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Test fixture: tests/fixtures/examples/ods-to-pdf/ledger.ods, a copy of
// tests/fixtures/office/ledger.ods (1,654 bytes). Probed structure: one sheet
// "Ledger", 3 columns (one table-column repeated 3 times) x 4 rows, formula
// cells C3 of:=[.B3]*10 and C4 of:=[.B4]*25 with no cached values.
// The live replay mirrors tests/office-suite.spec.ts for the same fixture,
// which already proves the engine evaluates 40/50 and that PDF text
// extraction is reliable for this file; page count is asserted via pdf-lib.
const exampleOds = fileURLToPath(new URL('./fixtures/examples/ods-to-pdf/ledger.ods', import.meta.url));

// Serial: the live conversion loads the ~243 MB / ~1.3 GB engine (see office-suite).
test.describe.configure({ mode: 'serial' });

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODS', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// BrowserWorkflow run button: ods-to-pdf is a browser-workflow tool, so the
// button carries [data-run] (WorkbenchWorkflow uses [data-wb-run]).
async function clickRun(page: Page) {
  await page.locator('[data-wb-run], [data-run]').click();
}

// Independent pdf.js verification (same helper approach as office-suite).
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

test('ods-to-pdf landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/ods-to-pdf/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/ods-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert ODS to PDF', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'worked-example', 'sheets-and-printing', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The fixture on disk really is the probed ODS package.
  const fixture = await readFile(exampleOds);
  expect(fixture.length).toBe(1654);
  expect(fixture.subarray(0, 4).toString('hex')).toBe('504b0304'); // ZIP/ODF magic

  // Steps quote the real controls; requirements carry caps and engine facts.
  const steps = page.locator('.od-steps');
  await expect(steps).toContainText('Choose ODS');
  await expect(steps).toContainText('Convert ODS to PDF');
  await expect(steps).toContainText('243 MB');
  await expect(steps).toContainText('ledger.pdf');

  // Worked example is the probed Ledger structure, including unevaluated formulas.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('Scribbleminds ODS Ledger');
  await expect(worked).toContainText('of:=[.B3]*10');
  await expect(worked).toContainText('40');
  await expect(worked).toContainText('of:=[.B4]*25');
  await expect(worked).toContainText('50');
  await expect(page.locator('section[aria-labelledby="sheets-and-printing"]')).toContainText('Print Ranges');
  await expect(page.locator('section[aria-labelledby="sheets-and-printing"]')).toContainText('Page Style');

  const requirements = page.locator('section[aria-labelledby="file-requirements"] .od-rows').first();
  await expect(requirements).toContainText('10 MB');
  await expect(requirements).toContainText('Password-protected spreadsheets are rejected');
  await expect(requirements).toContainText('Chinese, Japanese and Korean');

  // Failure detail stays in closed <details>; the guide copy itself carries no
  // trust phrases (definition marketing FAQs are outside .od-guide and not
  // asserted here).
  // Failure copy lives in closed <details>; assert via textContent, as
  // rendered-text assertions skip hidden detail content.
  const failureText = await page
    .locator('section[aria-labelledby="if-it-fails"] .od-technical')
    .evaluate((el) => el.textContent ?? '');
  expect(failureText).toContain('could not be converted. Choose a valid, unlocked .ods file.');
  expect(failureText).toContain('password-protected. Remove the password before converting.');
  const allClosed = await page.locator('.od-technical').evaluateAll((els) => els.every((el) => !el.hasAttribute('open')));
  expect(allClosed).toBe(true);
  const guideText = (await page.locator('.od-guide').textContent()) ?? '';
  expect(guideText).not.toMatch(/runs in your browser/i);
  expect(guideText).not.toMatch(/no sign-?up required/i);
  expect(guideText).not.toMatch(/original stays intact/i);
  expect(guideText).not.toMatch(/no uploads? required/i);
  expect(guideText).not.toMatch(/zero uploads/i);
  expect(guideText).not.toMatch(/never leaves/i);

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(await page.locator('.faq-item summary').count());
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('ods-to-pdf test fixture runs through the real controls: evaluated formulas, one page, pdf-lib count', async ({ page }) => {
  test.setTimeout(600_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/ods-to-pdf/');
  await page.locator('input[type=file]').setInputFiles(exampleOds);
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await clickRun(page);
  const link = page.getByRole('link', { name: 'Download PDF ledger.pdf', exact: true });
  await expect(link).toBeVisible({ timeout: 240_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('ledger.pdf');

  const pdfBytes = await readFile((await download.path())!);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  // Page count via pdf-lib (independent of pdf.js below).
  const loaded = await PDFDocument.load(new Uint8Array(pdfBytes));
  expect(loaded.getPageCount()).toBe(1);

  // Extracted text: same strings office-suite already proves for this fixture.
  const pages = await readPdfPages(pdfBytes);
  expect(pages).toHaveLength(1);
  const text = pages.join('\n');
  expect(text).toContain('Scribbleminds');
  expect(text).toContain('Paper');
  expect(text).toContain('40'); // [.B3]*10 evaluated by the engine (B3 is 4)
  expect(text).toContain('50'); // [.B4]*25 evaluated by the engine (B4 is 2)
  expect(apiTraffic).toEqual([]);
});

test('ods-to-pdf refusal paths: wrong type, oversize and unreadable spreadsheet produce no download', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/ods-to-pdf/');

  await choose(page, 'notes.txt', Buffer.from('plain text is not a spreadsheet'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await page.goto('/pdf-tools/ods-to-pdf/');
  await choose(
    page,
    'big.ods',
    Buffer.alloc(11 * 1024 * 1024, 0),
    'application/vnd.oasis.opendocument.spreadsheet',
  );
  await expect(page.getByText(/exceeds/i)).toBeVisible();

  // Non-ODS bytes named .ods are refused by the processor with its verbatim
  // message, surfaced via role=alert, and no download is offered.
  await page.goto('/pdf-tools/ods-to-pdf/');
  await choose(
    page,
    'fake.ods',
    Buffer.from('not a zip spreadsheet at all'),
    'application/vnd.oasis.opendocument.spreadsheet',
  );
  await clickRun(page);
  await expect(page.getByRole('alert').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .ods file.' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();
  expect(posts).toEqual([]);
});

test('ods-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/ods-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ods-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ods-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.od-guide')).toHaveCount(0);
  await expect(page.locator('.od-table')).toHaveCount(0);
});
