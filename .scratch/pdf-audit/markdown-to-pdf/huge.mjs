import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed ${r.url()} ${r.failure()?.errorText}`); });

await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
const text = await readFile(`${OUT}/fixtures/huge-doc.md`, 'utf8');
const t0 = Date.now();
// Set the value directly so the auto-run starts after evaluate returns.
await page.evaluate((value) => {
  const ta = document.querySelector('.wb-md-textarea');
  ta.value = value;
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}, text);
console.log('pasted at', Date.now() - t0, 'ms');

// Track UI responsiveness while the conversion runs.
let polls = 0;
let maxGap = 0;
let last = Date.now();
const poll = setInterval(async () => {
  const now = Date.now();
  maxGap = Math.max(maxGap, now - last);
  last = now;
  polls += 1;
}, 100);

await page.waitForFunction(() => {
  const meta = document.querySelector('[data-wb-meta]');
  const err = document.querySelector('[data-wb-error]');
  const busy = document.querySelector('[data-wb-run]')?.disabled;
  return !busy && ((meta && !meta.hidden && meta.textContent.trim()) || (err && !err.hidden && err.textContent.trim()));
}, { timeout: 300000, polling: 250 });
clearInterval(poll);
const duration = Date.now() - t0;
const state = await page.evaluate(() => ({
  meta: document.querySelector('[data-wb-meta]')?.textContent?.trim(),
  error: document.querySelector('[data-wb-error]')?.hidden ? '' : document.querySelector('[data-wb-error]')?.textContent?.trim(),
  status: document.querySelector('[data-wb-status]')?.textContent?.trim(),
  actions: [...document.querySelectorAll('[data-wb-actions] > *')].map((e) => e.textContent.trim()),
}));
console.log('duration', duration, 'ms; timer polls', polls, 'maxGap', maxGap, 'ms; state', JSON.stringify(state));

const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.locator('[data-wb-actions] a[download$=".pdf"]').click()]);
const path = `${OUT}/downloads/huge-doc.pdf`;
await download.saveAs(path);
const bytes = await readFile(path);
const lib = await PDFDocument.load(bytes);
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const jdoc = await task.promise;
const n = jdoc.numPages;
const firstContent = await (await jdoc.getPage(1)).getTextContent();
const lastContent = await (await jdoc.getPage(n)).getTextContent();
const first = firstContent.items.map((i) => ('str' in i ? i.str : '')).join(' ');
const lastText = lastContent.items.map((i) => ('str' in i ? i.str : '')).join(' ');
console.log('pages', lib.getPageCount(), '/', n, 'bytes', bytes.length);
console.log('first:', first.slice(0, 120));
console.log('last:', lastText.slice(-160));
console.log('has Line 1:', first.includes('Line 1'), 'has Line 12000:', lastText.includes('Line 12000'));
await task.destroy();

// Print on >30 pages must refuse with a clear message.
await page.getByRole('button', { name: /^Print result/ }).click();
const printState = await page.waitForFunction(() => {
  const e = document.querySelector('[data-wb-error]');
  return e && !e.hidden && e.textContent.trim();
}, { timeout: 60000 }).then(() => page.evaluate(() => document.querySelector('[data-wb-error]')?.textContent?.trim())).catch(() => 'TIMEOUT');
console.log('print on huge:', printState);

// Delete after huge doc must clear everything and stay responsive.
await page.getByRole('button', { name: /^Delete result/ }).click();
await page.waitForTimeout(500);
console.log('after delete:', await page.evaluate(() => ({
  textareaLength: document.querySelector('.wb-md-textarea')?.value.length,
  meta: document.querySelector('[data-wb-meta]')?.textContent,
  actions: document.querySelector('[data-wb-actions]')?.children.length,
})));

console.log('errors:', errors);
await page.screenshot({ path: `${OUT}/screens/huge-doc-after.png` });
await context.close();
await browser.close();
