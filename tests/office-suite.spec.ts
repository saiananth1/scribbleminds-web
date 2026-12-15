import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Ticket 11 seams under test (same seams as Ticket 10):
//   S1 public tool pages (browser workflow for Excel/PowerPoint/ODS/ODP->PDF,
//      custom server workspaces for PDF->Excel and PDF->PowerPoint).
//   S2 server API accept -> enqueue -> poll -> retry at /api/office-jobs,
//      extended with a per-job direction.
//   S3 scheduled cleanup command scripts/cleanup-office-jobs.mjs (client-
//      observable half here; the cron half is verified by running the script,
//      see docs/research/office-engine-evaluation.md).
//
// Run this file with --workers=1: the server direction enforces a small
// concurrent-job cap, so parallel projects would 503 each other's creates.
// Serial also keeps memory bounded with the ~1.3 GB engine loaded.
test.describe.configure({ mode: 'serial' });

async function choose(page: Page, label: string, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label, exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

// Independent pdf.js verification. The full text is collected (done) before
// the document is destroyed: destroying the task early aborts the worker and
// can hang teardown (see the LO-WASM teardown caveat in the Phase-0 notes).
async function readPdfText(path: string) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  let done = false;
  let pages: string[] = [];
  try {
    const pdf = await task.promise;
    const out: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      out.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    pages = out;
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

async function makePdfBytes(lines: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([612, 792]);
  lines.forEach((line, index) => {
    page.drawText(line, { x: 72, y: 720 - index * 24, size: 14, font });
  });
  return Buffer.from(await pdf.save());
}

// Minimal ZIP reader for independently checking stub-provider OOXML output:
// the download must be a real editable Office file (editable cells/shapes,
// defined print area), not a renamed blob. Only DEFLATE entries are supported,
// which is what the stub writes.
function unzipEntry(zip: Buffer, wanted: string): string {
  let offset = 0;
  while (offset + 30 <= zip.length) {
    if (zip.readUInt32LE(offset) !== 0x04034b50) break;
    const method = zip.readUInt16LE(offset + 8);
    const compressed = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const name = zip.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const dataStart = offset + 30 + nameLength + extraLength;
    const data = zip.subarray(dataStart, dataStart + compressed);
    if (name === wanted) {
      if (method === 0) return data.toString('utf8');
      if (method === 8) return inflateRawSync(data).toString('utf8');
      throw new Error(`unsupported zip method ${method} for ${wanted}`);
    }
    offset = dataStart + compressed;
  }
  throw new Error(`missing zip entry ${wanted}`);
}

test('a guest converts an Excel file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/excel-to-pdf/');
  expect(response?.status()).toBe(200);

  const xlsx = await readFile(new URL('./fixtures/office/budget.xlsx', import.meta.url));
  await choose(page, 'Choose Excel', 'budget.xlsx', xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await expect(page.locator('[data-generic-workspace]').getByText('First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Convert Excel to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('budget.pdf');
  const pages = await readPdfText((await download.path())!);
  const text = pages.join('\n');
  // Sheet strings, both sheets, and LO-evaluated formula results (B3*10=40, B4*25=50).
  expect(text).toContain('Scribbleminds Budget Review');
  expect(text).toContain('Paper');
  expect(text).toContain('40');
  expect(text).toContain('50');
  expect(text).toContain('Second sheet carryover line');
  // The defined print area (A1:C4) keeps sheet 1 on one page; sheet 2 is page 2.
  expect(pages).toHaveLength(2);
  expect(apiTraffic).toEqual([]);
});

test('a guest converts a PowerPoint file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/powerpoint-to-pdf/');
  expect(response?.status()).toBe(200);

  const pptx = await readFile(new URL('./fixtures/office/deck.pptx', import.meta.url));
  await choose(page, 'Choose PowerPoint', 'deck.pptx', pptx, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await page.getByRole('button', { name: 'Convert PowerPoint to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF deck.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('deck.pdf');
  const pages = await readPdfText((await download.path())!);
  const text = pages.join('\n');
  expect(text).toContain('Scribbleminds Launch Deck');
  expect(text).toContain('First bullet');
  expect(text).toContain('Second bullet');
  expect(text).toContain('Reyes');
  expect(text).toContain('Amelia');
  expect(apiTraffic).toEqual([]);
});

test('a guest converts ODS and ODP files to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });

  await page.goto('/pdf-tools/ods-to-pdf/');
  const ods = await readFile(new URL('./fixtures/office/ledger.ods', import.meta.url));
  await choose(page, 'Choose ODS', 'ledger.ods', ods, 'application/vnd.oasis.opendocument.spreadsheet');
  await page.getByRole('button', { name: 'Convert ODS to PDF' }).click();
  let downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF ledger.pdf', exact: true }).click();
  let download = await downloading;
  expect(download.suggestedFilename()).toBe('ledger.pdf');
  let text = (await readPdfText((await download.path())!)).join('\n');
  expect(text).toContain('Scribbleminds');
  expect(text).toContain('Paper');
  expect(text).toContain('40');
  expect(text).toContain('50');

  await page.goto('/pdf-tools/odp-to-pdf/');
  const odp = await readFile(new URL('./fixtures/office/slides.odp', import.meta.url));
  await choose(page, 'Choose ODP', 'slides.odp', odp, 'application/vnd.oasis.opendocument.presentation');
  await page.getByRole('button', { name: 'Convert ODP to PDF' }).click();
  downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF slides.pdf', exact: true }).click();
  download = await downloading;
  expect(download.suggestedFilename()).toBe('slides.pdf');
  text = (await readPdfText((await download.path())!)).join('\n');
  expect(text).toContain('Scribbleminds ODP Slides');
  expect(text).toContain('First point');
  expect(text).toContain('Second point');
  expect(apiTraffic).toEqual([]);
});

test('excel-to-pdf rejects wrong-type and oversize files without uploading', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/excel-to-pdf/');
  await choose(page, 'Choose Excel', 'notes.txt', Buffer.from('plain text is not a spreadsheet'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await choose(
    page, 'Choose Excel', 'big.xlsx', Buffer.alloc(11 * 1024 * 1024, 0),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  await expect(page.getByText(/exceeds/i)).toBeVisible();
  expect(posts).toEqual([]);
});

test('pdf-to-excel discloses the upload and fails honestly without a provider', async ({ page }) => {
  test.setTimeout(120_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/office-jobs')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/pdf-to-excel/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeHidden();

  const pdfBytes = await makePdfBytes(['Café summary line for the excel export check.']);
  await choose(page, 'Choose PDF', 'export.pdf', pdfBytes, 'application/pdf');
  await expect(page.locator('[data-pdf-to-excel-workspace]')).toBeVisible();
  const disclosure = page.locator('[data-pdf-to-excel-workspace] [data-disclosure]');
  await expect(disclosure).toContainText('uploads your file');
  await expect(disclosure).toContainText('temporarily');
  // Selecting a file must not upload anything; only the explicit action does.
  expect(apiTraffic).toEqual([]);

  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  await expect(page.locator('[data-pdf-to-excel-workspace]').getByRole('alert').getByText('PDF to Excel conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry conversion', exact: true })).toBeVisible();
  expect(apiTraffic.length).toBeGreaterThan(0);
});

test('pdf-to-powerpoint discloses the upload and fails honestly without a provider', async ({ page }) => {
  test.setTimeout(120_000);
  const response = await page.goto('/pdf-tools/pdf-to-powerpoint/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-pdf-to-powerpoint-workspace]')).toBeHidden();

  const pdfBytes = await makePdfBytes(['Summary line for the powerpoint export check.']);
  await choose(page, 'Choose PDF', 'export.pdf', pdfBytes, 'application/pdf');
  await expect(page.locator('[data-pdf-to-powerpoint-workspace]')).toBeVisible();
  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  await expect(page.locator('[data-pdf-to-powerpoint-workspace]').getByRole('alert').getByText('PDF to PowerPoint conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Retry conversion', exact: true })).toBeVisible();
});

test('office-jobs API validates the direction and per-direction lifecycles', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-to-excel/');
  const postDocument = (name: string, mimeType: string, buffer: Buffer, direction?: string) => {
    const form: Record<string, { name: string; mimeType: string; buffer: Buffer } | string> = {
      document: { name, mimeType, buffer },
    };
    if (direction !== undefined) form.direction = direction;
    return page.request.post('/api/office-jobs/', {
      headers: { Origin: new URL(page.url()).origin },
      multipart: form,
    });
  };

  const badDirection = await postDocument('state.pdf', 'application/pdf', await makePdfBytes(['x']), 'pdf-to-kepler');
  expect(badDirection.status()).toBe(400);

  for (const direction of ['pdf-to-excel', 'pdf-to-powerpoint']) {
    const created = await postDocument('state.pdf', 'application/pdf', await makePdfBytes([`Terminal state check ${direction}.`]), direction);
    expect(created.status()).toBe(202);
    const { id } = (await created.json()) as { id: string };
    let terminal: { status: string; retryable?: boolean; code?: string } | undefined;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await page.waitForTimeout(500);
      const poll = await page.request.get(`/api/office-jobs/?id=${id}`);
      expect(poll.status()).toBe(200);
      const state = (await poll.json()) as { status: string; retryable?: boolean; code?: string };
      if (state.status === 'failed' || state.status === 'succeeded') {
        terminal = state;
        break;
      }
    }
    // Without a provider key the job ends in the honest unconfigured state.
    expect(terminal?.status).toBe('failed');
    expect(terminal?.code).toBe('provider-unconfigured');
    expect(terminal?.retryable).toBe(true);
    const retryTerminal = await page.request.post('/api/office-jobs/retry/', {
      headers: { Origin: new URL(page.url()).origin },
      data: { id },
    });
    expect(retryTerminal.status()).toBe(202);
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await page.waitForTimeout(500);
      const poll = await page.request.get(`/api/office-jobs/?id=${id}`);
      const state = (await poll.json()) as { status: string };
      if (state.status === 'failed' || state.status === 'succeeded') break;
    }
    // Nothing to download from an unconfigured job.
    const download = await page.request.get(`/api/office-jobs/download?id=${id}`);
    expect(download.status()).toBe(404);
  }

  // Omitting the direction keeps the Ticket 10 default (pdf-to-word).
  const legacy = await postDocument('legacy.pdf', 'application/pdf', await makePdfBytes(['Legacy default check.']));
  expect(legacy.status()).toBe(202);
  const { id: legacyId } = (await legacy.json()) as { id: string };
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await page.waitForTimeout(500);
    const poll = await page.request.get(`/api/office-jobs/?id=${legacyId}`);
    const state = (await poll.json()) as { status: string };
    if (state.status === 'failed' || state.status === 'succeeded') break;
  }
});

// Editable-output verification through the managed-provider adapter. Runs only
// against a server started with OFFICE_CONVERT_API_KEY + OFFICE_PROVIDER_URL
// pointing at the local test stub (tests/helpers/stub-office-provider.mjs):
// the stub returns hand-built editable OOXML so the suite can verify the
// adapter plumbing (output parameter, magic check, MIME, editable elements,
// print area) without vendor accounts. Skipped otherwise — never fake output.
const providerLive = process.env.OFFICE_LIVE_PROVIDER === '1';
test('pdf-to-excel downloads an editable workbook with a print area when a provider answers', async ({ page }) => {
  test.skip(!providerLive, 'needs a stub-backed provider (OFFICE_LIVE_PROVIDER=1)');
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-to-excel/');
  await choose(page, 'Choose PDF', 'table.pdf', await makePdfBytes(['Stub provider table check.']), 'application/pdf');
  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download Excel file/, exact: false }).click({ timeout: 60_000 });
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  const bytes = Buffer.from(await readFile((await download.path())!));
  expect(bytes.subarray(0, 4).toString('hex')).toBe('504b0304');
  // The stub workbook is hand-built editable OOXML: the cell text lives in
  // the sheet XML (openpyxl writes it inline) and the print area is a
  // workbook-level defined name.
  const sheet = unzipEntry(bytes, 'xl/worksheets/sheet1.xml');
  expect(sheet).toContain('Editable stub cell');
  const workbook = unzipEntry(bytes, 'xl/workbook.xml');
  expect(workbook).toContain('Print_Area');
});

test('pdf-to-powerpoint downloads an editable deck when a provider answers', async ({ page }) => {
  test.skip(!providerLive, 'needs a stub-backed provider (OFFICE_LIVE_PROVIDER=1)');
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-to-powerpoint/');
  await choose(page, 'Choose PDF', 'slides.pdf', await makePdfBytes(['Stub provider slides check.']), 'application/pdf');
  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PowerPoint file/, exact: false }).click({ timeout: 60_000 });
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.pptx$/);
  const bytes = Buffer.from(await readFile((await download.path())!));
  expect(bytes.subarray(0, 4).toString('hex')).toBe('504b0304');
  const slide = unzipEntry(bytes, 'ppt/slides/slide1.xml');
  expect(slide).toContain('Editable stub shape');
});

test('a keyboard-only guest converts Excel to PDF at 320px width', async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/pdf-tools/excel-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined).catch(() => undefined));
  // Safari moves Tab through form controls only; Option+Tab reaches every
  // control including buttons and links. Chromium reaches all with plain Tab.
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const pressTab = () => page.keyboard.press(tabKey);

  const chooseButton = page.getByRole('button', { name: 'Choose Excel', exact: true });
  await expect(chooseButton).toBeEnabled();
  for (let tab = 0; tab < 60; tab += 1) {
    if (await chooseButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(chooseButton).toBeFocused();
  let opened = false;
  for (let attempt = 0; attempt < 3 && !opened; attempt += 1) {
    const seen = page.waitForEvent('filechooser', { timeout: 10_000 }).catch(() => null);
    await chooseButton.press('Enter');
    const picker = await seen;
    if (picker) {
      const xlsx = await readFile(new URL('./fixtures/office/budget.xlsx', import.meta.url));
      await picker.setFiles({
        name: 'budget.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: xlsx,
      });
      opened = true;
    }
  }
  expect(opened).toBe(true);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();

  const convertButton = page.getByRole('button', { name: 'Convert Excel to PDF', exact: true });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await convertButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(convertButton).toBeFocused();
  await convertButton.press('Enter');
  const downloadLink = page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true });
  await expect(downloadLink).toBeVisible({ timeout: 120_000 });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await downloadLink.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(downloadLink).toBeFocused();
  const downloading = page.waitForEvent('download');
  await downloadLink.press('Enter');
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('budget.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages.join('\n')).toContain('Scribbleminds Budget Review');
});
