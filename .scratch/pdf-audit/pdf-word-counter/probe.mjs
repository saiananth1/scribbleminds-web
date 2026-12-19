import { chromium } from '@playwright/test';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', m => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', e => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', r => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

const file = process.argv[2] || 'simple-3p.pdf';
await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[data-wb-file]', `${CORPUS}/${file}`);
// wait until either table or error
try {
  await page.waitForSelector('table.wb-table, [data-wb-error]:not([hidden])', { timeout: 30000 });
} catch { console.log('TIMEOUT waiting for table/error'); }
await page.waitForTimeout(1500);
const state = await page.evaluate(() => {
  const err = document.querySelector('[data-wb-error]');
  const meta = document.querySelector('[data-wb-meta]');
  const status = document.querySelector('[data-wb-status]');
  const table = document.querySelector('table.wb-table');
  const rows = table ? [...table.rows].map(r => [...r.cells].map(c => c.textContent)) : null;
  const stage = document.querySelector('form[data-workbench-tool]')?.dataset.wbStage;
  const body = document.body;
  return {
    stage,
    error: err && !err.hidden ? err.textContent : null,
    meta: meta ? { text: meta.textContent, hidden: meta.hidden } : null,
    status: status?.textContent,
    rows: rows ? rows.slice(0, 8).concat(rows.length > 8 ? [['...', `${rows.length} rows`]] : []) : null,
    rowCount: rows?.length ?? 0,
    scrollWidth: body.scrollWidth, innerWidth: window.innerWidth,
  };
});
console.log(JSON.stringify(state, null, 2));
console.log('LOGS:', logs.length ? logs : 'none');
await page.screenshot({ path: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-word-counter/probe-${file.replace(/[^a-z0-9.-]/gi, '_')}.png`, fullPage: false });
await browser.close();
