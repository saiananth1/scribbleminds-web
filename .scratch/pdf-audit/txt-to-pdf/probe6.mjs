import { chromium } from '@playwright/test';
import { createCanvas } from '@napi-rs/canvas';
import { readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/txt-to-pdf';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function choose(name, content) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 120_000 });
  return (await page.locator('[data-results] a[download]').count()) > 0;
}
async function download(saveAs) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  await writeFile(`${OUT}/downloads/${saveAs}`, bytes);
  return bytes;
}

async function renderPng(pdfBytes, saveAs) {
  const task = getDocument({ data: new Uint8Array(pdfBytes), useSystemFonts: true });
  const doc = await task.promise;
  const pdfPage = await doc.getPage(1);
  const viewport = pdfPage.getViewport({ scale: 3 });
  const canvas = createCanvas(viewport.width, viewport.height);
  const canvasContext = canvas.getContext('2d');
  await pdfPage.render({ canvasContext, viewport, canvas }).promise;
  await writeFile(`${OUT}/${saveAs}`, canvas.toBuffer('image/png'));
  await task.destroy();
}

for (const [id, content] of [
  ['arabic', 'مرحبا بالعالم\nمرحبا بالعالم\n'],
  ['khmer', 'ខ្មែរ\n'],
  ['thai', 'สวัสดี\n'],
]) {
  await goto();
  await choose(`${id}.txt`, content);
  if (await convert()) {
    const bytes = await download(`${id}-render.pdf`);
    await renderPng(bytes, `${id}.png`);
    console.log(`rendered ${id}.png`);
  }
}

// Invalid replacement through Upload again while a valid file is selected.
await goto();
await choose('good.txt', 'good content\n');
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Upload again' }).click();
await (await chooser).setFiles({ name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
await page.waitForTimeout(400);
console.log('replace-invalid:', JSON.stringify({
  visibleError: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
  groupError: (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '',
  rows: await page.locator('[data-files] li').allTextContents(),
  runDisabled: await page.getByRole('button', { name: 'Convert TXT to PDF' }).isDisabled(),
}));
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 60_000 });
console.log('  converts old file afterwards:', await page.locator('[data-results] a[download]').count());

// Convert with no file at all (button is enabled by script).
await goto();
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
await page.waitForTimeout(300);
console.log('no-file convert:', JSON.stringify({
  error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
  groupError: (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '',
  links: await page.locator('[data-results] a[download]').count(),
}));

await browser.close();
