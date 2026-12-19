import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
const t0 = Date.now();
await page.locator('[data-wb-file]').setInputFiles(corpus + '/sixty-pages.pdf');
await page.waitForSelector('main table', { timeout: 30000 });
await page.waitForTimeout(4000);
const state = await page.evaluate(() => ({
  rows: document.querySelectorAll('main table tr').length,
  previewPages: document.querySelectorAll('.preview-page').length,
  canvases: document.querySelectorAll('.preview-paper canvas').length,
  docScrollW: document.documentElement.scrollWidth,
  docClientW: document.documentElement.clientWidth,
  tableWrapOverflow: getComputedStyle(document.querySelector('.wb-table-wrap')).overflowX,
}));
console.log('sixty-pages mobile:', JSON.stringify(state), 'elapsed ms:', Date.now() - t0);
console.log('logs:', logs.length ? logs.join('\n') : '(none)');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-page-dimensions/sixty-pages-mobile.png', fullPage: true });
await browser.close();
