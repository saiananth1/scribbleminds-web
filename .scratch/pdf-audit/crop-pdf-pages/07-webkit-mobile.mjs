// WebKit mobile pass (390x844) for /app/crop-pdf-pages/.
import { webkit } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const log = [];
const errors = [];
const rec = (name, value) => { log.push({ name, value }); console.log(name, '=>', JSON.stringify(value)); };

const browser = await webkit.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/mixed-sizes.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(1200);
rec('after-upload', await page.evaluate(() => ({
  status: document.querySelector('[data-status]')?.textContent,
  rows: document.querySelectorAll('[data-list] > li').length,
  checked: document.querySelectorAll('[data-list] input:checked').length,
  overflow: document.documentElement.scrollWidth > window.innerWidth,
})));
for (const [side, value] of Object.entries({ top: 10, right: 5, bottom: 15, left: 20 })) await page.locator(`[data-margin="${side}"]`).fill(String(value));
rec('guide-visible', await page.locator('[data-crop-mask]').isVisible());
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]', { timeout: 30000 });
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').click()]);
const saved = `${OUT}webkit-mobile-mixed-sizes-cropped.pdf`;
await download.saveAs(saved);
const doc = await PDFDocument.load(await (await import('node:fs/promises')).readFile(saved));
rec('download', { filename: download.suggestedFilename(), pages: doc.getPageCount(), firstCrop: (() => { const c = doc.getPage(0).getCropBox(); return [c.x, c.y, c.width, c.height]; })() });
rec('overflow-after-result', await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth));
await page.screenshot({ path: `${OUT}webkit-mobile-result.png`, fullPage: false });
await browser.close();
await writeFile(`${OUT}07-webkit-mobile.json`, JSON.stringify({ log, errors }, null, 2));
console.log('ERRORS:', errors);
