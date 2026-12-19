// Probe result DOM + download after one run of number-pdf-pages.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/number-pdf-pages';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
await page.goto(`${BASE}/app/number-pdf-pages/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 20000 });
// change controls: top-right, generous, start 10
await page.locator('input[name=position][value=top-right]').check();
await page.locator('select[name=margin]').selectOption('generous');
await page.locator('input[name=start]').fill('10');
await page.waitForTimeout(400);
const preview = await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] .preview-paper svg')].map(s => ({ text: s.textContent, transform: s.querySelector('text, g')?.getAttribute('transform') })));
console.log('PREVIEW', JSON.stringify(preview));
await page.locator('[data-run]').click();
await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 60000 });
await page.waitForTimeout(300);
const result = await page.evaluate(() => ({
  resultsHidden: document.querySelector('[data-results]')?.hidden,
  resultList: document.querySelector('[data-result-list]')?.innerHTML?.slice(0, 3000),
  status: document.querySelector('[data-status]')?.textContent,
  error: document.querySelector('[data-error]')?.textContent,
  ready: document.querySelector('[data-pdf-ready]')?.textContent?.trim(),
}));
console.log(JSON.stringify(result, null, 1));
const link = page.locator('[data-result-list] a[download]').first();
console.log('link count', await page.locator('[data-result-list] a[download]').count());
const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
console.log('download suggested filename', download.suggestedFilename());
await download.saveAs(`${OUT}/probe-simple-3p-numbered.pdf`);
console.log('LOGS', logs);
await browser.close();
