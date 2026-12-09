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

async function sourcePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  return pdf;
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

test('a guest protects a PDF and unlocks it with the applicable password', async ({ page }) => {
  const password = 'Montréal-étoile';
  await page.goto('/pdf-tools/protect-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await (await sourcePdf()).save());
  await page.getByLabel('Open password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const protectedBytes = await downloadPdf(page);
  await expect(readText(protectedBytes)).rejects.toMatchObject({ name: 'PasswordException' });
  await expect(readText(protectedBytes, 'wrong')).rejects.toMatchObject({ name: 'PasswordException' });
  expect(await readText(protectedBytes, password)).toEqual(['Original PDF text']);

  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, protectedBytes, 'protected.pdf');
  const input = page.getByLabel('PDF password', { exact: true });
  await input.fill('wrong');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('password');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await input.fill(password);
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  expect(await readText(await downloadPdf(page))).toEqual(['Original PDF text']);
  expect(privateRequests).toEqual([]);
});

test('a guest signs a PDF with their own name without uploading it', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await (await sourcePdf()).save());
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const signed = await downloadPdf(page);
  const text = await readText(signed);
  expect(text.join(' ')).toContain('Amelia Reyes');
  expect(text.join(' ')).toContain('Original PDF text');
  expect(privateRequests).toEqual([]);
});

test('a guest compresses a PDF without uploading it', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  const input = await (await sourcePdf()).save();
  await pickPdf(page, input);
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const output = await downloadPdf(page);
  const text = await readText(output);
  expect(text).toEqual(['Original PDF text']);
  expect(output.length).toBeGreaterThan(0);
  expect(privateRequests).toEqual([]);
});
