// Probe the app workflow with simple-3p.pdf: upload, inspect workspace, run, capture download.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const OUT = new URL('.', import.meta.url).pathname;
const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
await mkdir(`${OUT}downloads`, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', m => { if (m.type() !== 'debug') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', e => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', r => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-header-footer/`, { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-header-footer-file', `${CORPUS}/simple-3p.pdf`);
await page.waitForTimeout(2500);

const state = await page.evaluate(() => {
  const form = document.querySelector('form');
  const visible = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  return {
    stage: form?.getAttribute('data-wb-stage'),
    bodyClass: document.body.className,
    status: document.querySelector('[data-wb-status]')?.textContent,
    error: document.querySelector('[data-wb-error]')?.textContent,
    meta: document.querySelector('[data-wb-meta]')?.textContent,
    actions: [...document.querySelectorAll('[data-wb-actions] a, [data-wb-actions] button')].map(el => ({ text: el.textContent.trim(), href: el.getAttribute('href'), download: el.getAttribute('download') })),
    previewPages: document.querySelectorAll('.preview-paper').length,
    previewCount: document.querySelector('.preview-pages')?.dataset.pageCount,
    previewPaper: [...document.querySelectorAll('.preview-paper')].slice(0, 3).map(p => ({ page: p.dataset.pageNumber, w: p.dataset.width, h: p.dataset.height })),
    visibleButtons: [...document.querySelectorAll('button')].filter(visible).map(b => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)),
    overlaySvg: [...document.querySelectorAll('.preview-paper svg')].slice(0, 6).map(s => ({ attrs: [...s.attributes].map(a => `${a.name}=${a.value}`).join(' '), text: s.textContent })),
  };
});
console.log(JSON.stringify(state, null, 1));

// Run
const run = page.locator('button[type="submit"]');
console.log('run count', await run.count(), 'visible', await run.first().isVisible());
const downloadPromise = page.waitForEvent('download', { timeout: 20000 }).catch(e => null);
await run.first().click();
const download = await downloadPromise;
if (download) {
  const path = `${OUT}downloads/${download.suggestedFilename()}`;
  await download.saveAs(path);
  console.log('downloaded', path);
}
await page.waitForTimeout(1000);
const after = await page.evaluate(() => ({
  status: document.querySelector('[data-wb-status]')?.textContent,
  error: document.querySelector('[data-wb-error]')?.textContent,
  meta: document.querySelector('[data-wb-meta]')?.textContent,
  actions: [...document.querySelectorAll('[data-wb-actions] a, [data-wb-actions] button')].map(el => ({ text: el.textContent.trim(), href: el.getAttribute('href')?.slice(0, 50), download: el.getAttribute('download') })),
}));
console.log('after run:', JSON.stringify(after, null, 1));
console.log('logs:', logs);
await page.screenshot({ path: `${OUT}probe-simple-3p.png`, fullPage: true });
await browser.close();
