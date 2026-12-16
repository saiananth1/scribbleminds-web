import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Keep the memory-intensive browser conversion tests serial.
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
