import { chromium } from 'playwright';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const issues = { console: [], pageErrors: [], failed: [] };
page.on('console', (m) => { if (m.type() === 'error') issues.console.push(m.text()); });
page.on('pageerror', (e) => issues.pageErrors.push(String(e)));
page.on('requestfailed', (r) => { const f = r.failure(); if (f && !/ERR_ABORTED/.test(f.errorText)) issues.failed.push(r.url()); });
await page.goto('http://127.0.0.1:4361/pdf-tools/pdf-structure/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForFunction(() => document.querySelector('.wb-table'), null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(500);
const out = await page.evaluate(() => ({
  stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
  meta: document.querySelector('[data-wb-meta]')?.textContent,
  rows: [...document.querySelectorAll('.wb-table tr')].map((tr) => tr.textContent.trim()),
  resetVisible: !!document.querySelector('[data-app-reset]') && getComputedStyle(document.querySelector('[data-app-reset]')).display !== 'none',
}));
console.log(JSON.stringify({ out, issues }, null, 1));
await browser.close();
