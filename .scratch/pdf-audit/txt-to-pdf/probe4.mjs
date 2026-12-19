import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function chooseFiles(files) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles(files);
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim() || document.querySelector('[data-group-error]')?.textContent?.trim(), null, { timeout: 120_000 });
  return {
    error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    groupError: (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '',
    links: await page.locator('[data-results] a[download]').count(),
  };
}
async function extract() {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const p = await doc.getPage(i);
    const c = await p.getTextContent();
    pages.push(c.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
  }
  const count = doc.numPages;
  await task.destroy();
  return { count, text: pages.join('\n') };
}

// 1. Decomposed accents (e + combining acute), common on macOS.
await goto();
await chooseFiles([{ name: 'decomposed.txt', mimeType: 'text/plain', buffer: Buffer.from('Cafe\u0301 na\u0308ive re\u0301sume\u0301\n') }]);
let result = await convert();
let info = result.links ? await extract() : null;
console.log('decomposed:', JSON.stringify({ ...result, ...info }));

// 2. Non-breaking space and other Western European punctuation.
await goto();
await chooseFiles([{ name: 'nbsp.txt', mimeType: 'text/plain', buffer: Buffer.from('one\u00a0two \u2014 three\u2026 \u201cquoted\u201d \u00a9 \u00ae \u00a5\n') }]);
result = await convert();
info = result.links ? await extract() : null;
console.log('nbsp:', JSON.stringify({ ...result, ...info }));

// 3. CR-only line endings.
await goto();
await chooseFiles([{ name: 'cr-only.txt', mimeType: 'text/plain', buffer: Buffer.from('alpha\rbeta\rgamma\r') }]);
result = await convert();
info = result.links ? await extract() : null;
console.log('cr-only:', JSON.stringify({ ...result, ...info }));

// 4. Two files at once.
await goto();
await chooseFiles([
  { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a\n') },
  { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('b\n') },
]);
result = await convert();
console.log('two-files:', JSON.stringify(result));

// 5. Keyboard flow: focus Choose TXT, Enter opens chooser.
await goto();
await page.getByRole('button', { name: 'Choose TXT', exact: true }).focus();
const chooser = page.waitForEvent('filechooser');
await page.keyboard.press('Enter');
await (await chooser).setFiles({ name: 'keyboard.txt', mimeType: 'text/plain', buffer: Buffer.from('keyboard\n') });
result = await convert();
console.log('keyboard:', JSON.stringify(result));

// 6. Export As on a 50-page result: expect a clear 30-page error, not a silent partial export.
await goto();
await chooseFiles([{ name: 'fifty.txt', mimeType: 'text/plain', buffer: Buffer.from(Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n')) }]);
result = await convert();
console.log('fifty result:', JSON.stringify(result));
if (result.links) {
  await page.getByRole('button', { name: 'Export As' }).click();
  await page.getByRole('menuitem', { name: 'Image (.jpg)' }).click();
  await page.waitForTimeout(2500);
  const errorText = (await page.locator('[data-error]').first().textContent())?.trim() ?? '';
  const statusText = (await page.locator('[data-status]').first().textContent())?.trim() ?? '';
  console.log('export-50:', JSON.stringify({ errorText, statusText }));
}

console.log('log:', log);
await browser.close();
