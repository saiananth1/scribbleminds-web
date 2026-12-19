// Focused checks: invalid picks in isolation, and stale-file carry-over after a refused pick.
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = new URL('./shots/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

const read = () => page.evaluate(() => ({
  groupError: document.querySelector('[data-group-error]')?.textContent.trim() ?? '',
  formError: document.querySelector('.form-error[data-visible] [data-error]')?.textContent.trim() ?? '',
  selection: [...document.querySelectorAll('[data-files] li, [data-selection] ul li')].map((el) => el.textContent.trim()),
  workspace: Boolean(document.querySelector('[data-generic-workspace]:not([hidden])')),
  download: document.querySelector('[data-results] a[download]')?.getAttribute('download') ?? null,
  status: document.querySelector('[data-status]')?.textContent.trim() ?? '',
}));

async function fresh() {
  await page.goto(BASE + '/app/pdf-to-pdfa/', { waitUntil: 'networkidle' });
}
async function pick(path) { await page.locator('[data-file]').setInputFiles(path); }
async function pickPayload(payload) { await page.locator('[data-file]').setInputFiles(payload); }
const run = () => page.locator('form[data-browser-tool] [data-run]').first().click();
async function runIfVisible() {
  if (await page.locator('form[data-browser-tool] [data-run]').first().isVisible()) await run();
  else console.log('(run button not visible - nothing to click)');
}

console.log('--- 1. zero-byte on a fresh page');
await fresh();
await pick(`${CORPUS}/zero-byte.pdf`);
console.log(await read());
await page.screenshot({ path: OUT + 'invalid-zero-byte-fresh.png' });
await runIfVisible();
await page.waitForTimeout(800);
console.log('after run:', await read());

console.log('--- 2. wrong type on a fresh page');
await fresh();
await pickPayload({ name: 'unicode.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
console.log(await read());
await runIfVisible();
await page.waitForTimeout(800);
console.log('after run:', await read());

console.log('--- 3. oversize on a fresh page');
await fresh();
await pickPayload({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(11 * 1024 * 1024, 0) });
console.log(await read());
await page.screenshot({ path: OUT + 'invalid-oversize-fresh.png' });

console.log('--- 4. stale carry-over: one-page.pdf then zero-byte.pdf');
await fresh();
await pick(`${CORPUS}/one-page.pdf`);
await page.waitForFunction(() => !document.querySelector('[data-generic-workspace]')?.hasAttribute('hidden'), null, { timeout: 30_000 });
await pick(`${CORPUS}/zero-byte.pdf`);
console.log('after refused pick:', await read());
await page.screenshot({ path: OUT + 'carry-over-refused-pick.png' });
const [download] = await Promise.all([
  page.waitForEvent('download', { timeout: 240_000 }),
  run(),
]);
console.log('downloaded after run:', download.suggestedFilename());
await page.waitForTimeout(1000);
console.log('final state:', await read());
await page.screenshot({ path: OUT + 'carry-over-after-run.png' });

console.log('--- 5. stale carry-over: one-page.pdf then wrong-type');
await fresh();
await pick(`${CORPUS}/one-page.pdf`);
await page.waitForFunction(() => !document.querySelector('[data-generic-workspace]')?.hasAttribute('hidden'), null, { timeout: 30_000 });
await pickPayload({ name: 'unicode.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
console.log('after refused pick:', await read());

console.log('pageerrors:', errors);
await browser.close();
