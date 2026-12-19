// Check how sixty-pages is presented: page-count label vs rendered preview sheets.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(`${CORPUS}/sixty-pages.pdf`);
await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 25000 });
await page.waitForTimeout(1500);
const state = await page.evaluate(() => ({
  papers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
  pageCount: document.querySelector('[data-generic-preview] .preview-pages')?.dataset.pageCount,
  toolbar: document.querySelector('[data-generic-preview]')?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 220),
  pagerSelect: document.querySelector('[data-generic-preview] select')?.outerHTML?.slice(0, 300),
  meta: document.querySelector('[data-files]')?.textContent?.trim().replace(/\s+/g, ' '),
}));
console.log(JSON.stringify(state, null, 1));
// scroll the preview pane to see whether more sheets load
await page.locator('[data-generic-preview]').evaluate((el) => { el.scrollTop = el.scrollHeight; });
await page.waitForTimeout(1500);
console.log('papers after scroll:', await page.evaluate(() => document.querySelectorAll('[data-generic-preview] .preview-paper').length));
await browser.close();
