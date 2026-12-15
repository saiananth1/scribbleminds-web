import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Ticket 10 seams under test:
//   S1 public tool pages (browser workflow for Word/ODT->PDF, custom
//      server workspace for PDF->Word).
//   S2 server API accept -> enqueue -> poll -> retry at /api/office-jobs.
//   S3 scheduled cleanup command scripts/cleanup-office-jobs.mjs (the
//      Playwright suite covers the client-observable half: uploads are kept
//      temporarily for retry and removed on final failure, success, or
//      expiry; the cron half is verified by running the script, see
//      docs/research/office-engine-evaluation.md).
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

test('a guest converts a Word file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/word-to-pdf/');
  expect(response?.status()).toBe(200);

  const docx = await readFile(new URL('./fixtures/office/meeting.docx', import.meta.url));
  await choose(page, 'Choose Word', 'meeting.docx', docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await expect(page.locator('[data-generic-workspace]').getByText('First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.')).toHaveCount(0);
  await expect(page.locator('[data-generic-workspace]').getByText('Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Convert Word to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF meeting.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('meeting.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages.join('\n')).toContain('Scribbleminds Meeting Notes');
  expect(pages.join('\n')).toContain('summary line');
  expect(pages.join('\n')).toContain('Reyes, Amelia');
  expect(apiTraffic).toEqual([]);
});

test('a guest converts an ODT file to PDF on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/odt-to-pdf/');
  expect(response?.status()).toBe(200);

  const odt = await readFile(new URL('./fixtures/office/notes.odt', import.meta.url));
  await choose(page, 'Choose ODT', 'notes.odt', odt, 'application/vnd.oasis.opendocument.text');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await expect(page.locator('[data-generic-workspace]').getByText('First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Convert ODT to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF notes.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('notes.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages.join('\n')).toContain('Scribbleminds ODT Notes');
  expect(pages.join('\n')).toContain('summary line');
  expect(apiTraffic).toEqual([]);
});

test('word-to-pdf rejects wrong-type and oversize files without uploading', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/word-to-pdf/');
  await choose(page, 'Choose Word', 'notes.txt', Buffer.from('plain text is not a word file'), 'text/plain');
  await expect(page.locator('[data-group-error]')).toContainText('is not a supported file type');

  await choose(
    page, 'Choose Word', 'big.docx', Buffer.alloc(11 * 1024 * 1024, 0),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
  await expect(page.locator('[data-group-error]')).toContainText(/exceeds/i);
  expect(posts).toEqual([]);
});

test('pdf-to-word discloses the upload and fails honestly without a provider', async ({ page }) => {
  test.setTimeout(120_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/office-jobs')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/pdf-to-word/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeHidden();

  const pdfBytes = await makePdfBytes(['Café summary line for the word export check.']);
  await choose(page, 'Choose PDF', 'export.pdf', pdfBytes, 'application/pdf');
  await expect(page.locator('[data-pdf-to-word-workspace]')).toBeVisible();
  const disclosure = page.locator('[data-pdf-to-word-workspace] [data-disclosure]');
  await expect(disclosure).toContainText('uploads your file');
  await expect(disclosure).toContainText('temporarily');
  // Selecting a file must not upload anything; only the explicit action does.
  expect(apiTraffic).toEqual([]);

  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  await expect(page.locator('[data-pdf-to-word-workspace]').getByRole('alert').getByText('PDF to Word conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
  // The failure is recoverable by retrying (for example after an
  // administrator configures a provider), so Retry stays available.
  await expect(page.getByRole('button', { name: 'Retry conversion', exact: true })).toBeVisible();
  expect(apiTraffic.length).toBeGreaterThan(0);
});

test('pdf-to-word retry requeues a failed job', async ({ page }) => {
  // No timing tricks: the unconfigured failure is retryable (an administrator
  // may configure a provider later), so Retry requeues the same upload and
  // the poll loop runs the lifecycle again. The stale-lease interruption path
  // is covered by the same endpoint and verified separately (see decision notes).
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-to-word/');
  const pdfBytes = await makePdfBytes(['Retryable failure check.']);
  await choose(page, 'Choose PDF', 'retry.pdf', pdfBytes, 'application/pdf');
  await page.getByRole('button', { name: 'Upload and convert', exact: true }).click();
  const honest = 'PDF to Word conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.';
  const workspace = page.locator('[data-pdf-to-word-workspace]');
  await expect(workspace.getByRole('alert').getByText(honest)).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Retry conversion', exact: true }).click();
  // The server claims a queued job on first poll, so the requeued lifecycle
  // is observable as processing before it settles again.
  await expect(workspace.getByText('Converting on the server…')).toBeVisible({ timeout: 30_000 });
  await expect(workspace.getByRole('alert').getByText(honest)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download/i })).toHaveCount(0);
});

test('office-jobs API validates input and job states', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-to-word/');
  const postDocument = (name: string, mimeType: string, buffer: Buffer) =>
    page.request.post('/api/office-jobs/', {
      headers: { Origin: new URL(page.url()).origin },
      multipart: { document: { name, mimeType, buffer } },
    });

  const wrongType = await postDocument('note.txt', 'text/plain', Buffer.from('not a pdf'));
  expect(wrongType.status()).toBe(400);

  const oversize = await postDocument('big.pdf', 'application/pdf', Buffer.alloc(11 * 1024 * 1024, 0));
  expect(oversize.status()).toBe(413);

  const missing = await page.request.get('/api/office-jobs/?id=does-not-exist');
  expect(missing.status()).toBe(404);

  const retryMissing = await page.request.post('/api/office-jobs/retry/', {
    headers: { Origin: new URL(page.url()).origin },
    data: { id: 'does-not-exist' },
  });
  expect(retryMissing.status()).toBe(404);

  // A terminal unconfigured job is retryable: an administrator may configure
  // a provider later, and Retry re-runs the same upload. A job that never
  // failed cannot be retried.
  const pdfBytes = await makePdfBytes(['Terminal state check.']);
  const created = await postDocument('state.pdf', 'application/pdf', pdfBytes);
  expect(created.status()).toBe(202);
  const { id } = (await created.json()) as { id: string };
  let terminal = false;
  for (let attempt = 0; attempt < 40 && !terminal; attempt += 1) {
    await page.waitForTimeout(500);
    const poll = await page.request.get(`/api/office-jobs/?id=${id}`);
    expect(poll.status()).toBe(200);
    const state = (await poll.json()) as { status: string; retryable?: boolean };
    terminal = state.status === 'failed' || state.status === 'succeeded';
  }
  expect(terminal).toBe(true);
  const retryTerminal = await page.request.post('/api/office-jobs/retry/', {
    headers: { Origin: new URL(page.url()).origin },
    data: { id },
  });
  expect(retryTerminal.status()).toBe(202);
  // Poll the requeued job to terminal too: an abandoned queued job would
  // keep occupying a concurrency slot for later tests and runs.
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await page.waitForTimeout(500);
    const poll = await page.request.get(`/api/office-jobs/?id=${id}`);
    const state = (await poll.json()) as { status: string };
    if (state.status === 'failed' || state.status === 'succeeded') break;
  }

  const fresh = await postDocument('queued.pdf', 'application/pdf', pdfBytes);
  const { id: queuedId } = (await fresh.json()) as { id: string };
  const retryQueued = await page.request.post('/api/office-jobs/retry/', {
    headers: { Origin: new URL(page.url()).origin },
    data: { id: queuedId },
  });
  expect(retryQueued.status()).toBe(409);
  // Leave no abandoned job behind: poll it to its terminal state.
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await page.waitForTimeout(500);
    const poll = await page.request.get(`/api/office-jobs/?id=${queuedId}`);
    const state = (await poll.json()) as { status: string };
    if (state.status === 'failed' || state.status === 'succeeded') break;
  }

  // Spending/parallelism guard: with OFFICE_MAX_CONCURRENT=2, two open jobs
  // make a third fail fast with 503 instead of queueing unbounded work.
  // (This file runs with --workers=1 so the concurrent loop owns the server.)
  const OPEN = 2;
  const openIds: string[] = [];
  for (let n = 0; n < OPEN; n += 1) {
    const opened = await postDocument(`open-${n}.pdf`, 'application/pdf', pdfBytes);
    expect(opened.status()).toBe(202);
    openIds.push((await opened.json() as { id: string }).id);
  }
  const busy = await postDocument('three.pdf', 'application/pdf', pdfBytes);
  expect(busy.status()).toBe(503);
  await Promise.all(openIds.map(async (openId) => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await page.waitForTimeout(500);
      const poll = await page.request.get(`/api/office-jobs/?id=${openId}`);
      const state = (await poll.json()) as { status: string };
      if (state.status === 'failed' || state.status === 'succeeded') break;
    }
  }));
});

test('a keyboard-only guest converts Word to PDF at 320px width', async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/pdf-tools/word-to-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined).catch(() => undefined));
  // Safari moves Tab through form controls only; Option+Tab reaches every
  // control including buttons and links. Chromium reaches all with plain Tab.
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const pressTab = () => page.keyboard.press(tabKey);

  // Tab from the top until the Word picker has focus, then open it via keyboard.
  // The picker starts disabled until the workflow script hydrates, so wait
  // for it to become operable first.
  const chooseButton = page.getByRole('button', { name: 'Choose Word', exact: true });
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
      const docx = await readFile(new URL('./fixtures/office/meeting.docx', import.meta.url));
      await picker.setFiles({
        name: 'meeting.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: docx,
      });
      opened = true;
    }
  }
  expect(opened).toBe(true);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();

  // Tab to the Convert action and run it via keyboard alone. The workspace
  // heading shares the action's text, so the focused control must be the button.
  const convertButton = page.getByRole('button', { name: 'Convert Word to PDF', exact: true });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await convertButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(convertButton).toBeFocused();
  await convertButton.press('Enter');
  // The result renders a download link; reach it by keyboard and open it.
  const downloadLink = page.getByRole('link', { name: 'Download PDF meeting.pdf', exact: true });
  await expect(downloadLink).toBeVisible({ timeout: 120_000 });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await downloadLink.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(downloadLink).toBeFocused();
  const downloading = page.waitForEvent('download');
  await downloadLink.press('Enter');
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('meeting.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages.join('\n')).toContain('Scribbleminds Meeting Notes');
});
