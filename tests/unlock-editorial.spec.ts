import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function readText(bytes: Uint8Array, password?: string) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try {
    const document = await task.promise;
    return await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.flatMap((item) => 'str' in item ? [item.str] : []).join(' ');
    }));
  } finally {
    await task.destroy();
  }
}

async function protectedBytes(page: Page, password: string) {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  await page.goto('/pdf-tools/protect-pdf/');
  await pickPdf(page, await pdf.save());
  await page.getByLabel('Open password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  return downloadPdf(page);
}

test('unlock-pdf landing has distinct SEO metadata, an open-vs-owner comparison, a verified example, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/unlock-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/Unlock PDF — Remove a Password You Know/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Remove PDF password encryption in your browser with the open or owner password\. Wrong passwords download nothing, and your file and password are never uploaded\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/unlock-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Unlock PDF', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Open (user) password');
  await expect(comparison).toContainText('Owner password');
  await expect(comparison).toContainText('A password prompt appears before any page.');

  const example = page.locator('.tool-example');
  await expect(example).toContainText('Enter the correct PDF password.');
  await expect(example).toContainText('statement-unlocked.pdf');

  const app = await page.goto('/app/unlock-pdf/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('unlock-pdf worked example replays: wrong password downloads nothing, right password opens without a prompt', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const password = 'Montréal-étoile';
  const locked = await protectedBytes(page, password);
  await expect(readText(locked)).rejects.toMatchObject({ name: 'PasswordException' });

  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, locked, 'statement.pdf');
  const input = page.getByLabel('PDF password', { exact: true });
  await input.fill('wrong');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Enter the correct PDF password.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  await input.fill(password);
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('statement-unlocked.pdf');
  const unlocked = await readFile((await download.path())!);
  expect(await readText(unlocked)).toEqual(['Original PDF text']);
  expect(await readText(unlocked, password)).toEqual(['Original PDF text']);
  expect(uploads).toEqual([]);

  // An already-unlocked file gets the plain-language message and no download.
  const plain = await PDFDocument.create();
  plain.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, await plain.save(), 'open.pdf');
  await page.getByLabel('PDF password', { exact: true }).fill('anything');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('This PDF already opens without encryption.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});
