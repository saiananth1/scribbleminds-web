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
async function choose(name, content) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
}
async function convert() {
  const started = Date.now();
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 180_000 });
  return {
    ms: Date.now() - started,
    error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    links: await page.locator('[data-results] a[download]').count(),
  };
}

// Exactly 256 KiB of multi-byte Thai text (fits the byte cap, should be under 50 pages).
const unit = 'สวัสดีครับ ';
let thai = '';
while (Buffer.byteLength(thai + unit) <= 262_144) thai += unit;
thai += 'a'.repeat(262_144 - Buffer.byteLength(thai));
console.log('thai bytes:', Buffer.byteLength(thai));
await goto();
await choose('thai-256k.txt', thai);
const thaiResult = await convert();
console.log('thai-256k:', JSON.stringify(thaiResult));
if (thaiResult.links) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  console.log('  pages:', doc.numPages, 'size bytes:', bytes.length);
  await task.destroy();
}

// Messages at the byte boundary.
await goto();
await choose('over.txt', 'a'.repeat(262_145));
console.log('over selection message:', JSON.stringify((await page.locator('[data-group-error]').first().textContent())?.trim()));

await goto();
await choose('zero.txt', '');
console.log('zero selection message:', JSON.stringify((await page.locator('[data-group-error]').first().textContent())?.trim()));

console.log('log:', log);
await browser.close();
