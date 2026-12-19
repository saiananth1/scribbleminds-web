// Focused checks: Run with no file, zoom controls, Clear absence, invalid file through drop.
import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const issues = [];
page.on('console', (m) => { if (m.type() === 'error') issues.push('console.error: ' + m.text()); });
page.on('pageerror', (e) => issues.push('pageerror: ' + String(e)));
await page.goto(`${BASE}/app/pdf-fonts/`, { waitUntil: 'domcontentloaded' });
const input = page.locator('input[type=file]');
await input.waitFor({ state: 'attached' });

const state = () => page.evaluate(() => ({
  status: document.querySelector('[data-wb-status]')?.textContent?.trim() ?? '',
  error: (() => { const e = document.querySelector('[data-wb-error]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
  meta: (() => { const e = document.querySelector('[data-wb-meta]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
  output: document.querySelector('[data-wb-output]')?.textContent?.trim() ?? '',
  zoom: document.querySelector('.preview-toolbar')?.parentElement?.querySelector('[class*=zoom], span')?.textContent?.trim() ?? '',
}));

// 1) Run button visibility with no file
const run = page.locator('[data-wb-run]');
console.log('run visible initially:', await run.isVisible(), 'disabled:', await run.isDisabled());

// 2) Zoom sequence on a loaded file
await input.setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.waitForTimeout(2500);
const zoomLabel = () => page.evaluate(() => {
  const el = [...document.querySelectorAll('button, span, output, div')].find((n) => /^\d+%$/.test(n.textContent?.trim() ?? ''));
  return el?.textContent?.trim() ?? '';
});
const canvasW = () => page.evaluate(() => document.querySelector('.converter-preview-stage canvas')?.getBoundingClientRect().width ?? 0);
const plus = page.locator('button:has-text("+")').first();
const minus = page.locator('button:has-text("−")').first();
const fit = page.locator('button:has-text("Fit")').first();
console.log('zoom start:', await zoomLabel(), 'canvas', await canvasW());
for (let i = 0; i < 3; i += 1) { await plus.click(); await page.waitForTimeout(400); console.log('after +', i + 1, await zoomLabel(), 'canvas', await canvasW()); }
for (let i = 0; i < 3; i += 1) { await minus.click(); await page.waitForTimeout(400); console.log('after −', i + 1, await zoomLabel(), 'canvas', await canvasW()); }
await fit.click(); await page.waitForTimeout(400);
console.log('after Fit:', await zoomLabel(), 'canvas', await canvasW());

// 3) Does the table clip at narrow panel? check scrollWidth of wb-table-wrap vs clientWidth
const clip = await page.evaluate(() => {
  const wrap = document.querySelector('.wb-table-wrap');
  return wrap ? { scrollWidth: wrap.scrollWidth, clientWidth: wrap.clientWidth, overflowX: getComputedStyle(wrap).overflowX } : null;
});
console.log('table wrap clip (desktop):', JSON.stringify(clip));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts/focus-desktop.png' });
await ctx.close();

// 4) Mobile: table clipping inside the output panel
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mpage = await mctx.newPage();
await mpage.goto(`${BASE}/app/pdf-fonts/`, { waitUntil: 'domcontentloaded' });
await mpage.locator('input[type=file]').waitFor({ state: 'attached' });
await mpage.locator('input[type=file]').setInputFiles(path.join(CORPUS, 'tables.pdf'));
await mpage.waitForTimeout(3000);
const m = await mpage.evaluate(() => {
  const wrap = document.querySelector('.wb-table-wrap');
  const table = wrap?.querySelector('table');
  return {
    wrap: wrap ? { scrollWidth: wrap.scrollWidth, clientWidth: wrap.clientWidth, overflowX: getComputedStyle(wrap).overflowX } : null,
    tableWidth: table?.getBoundingClientRect().width ?? 0,
    docWidth: document.documentElement.scrollWidth,
    innerWidth: innerWidth,
    outputText: document.querySelector('[data-wb-output]')?.textContent?.trim().slice(0, 200) ?? '',
  };
});
console.log('mobile tables:', JSON.stringify(m));
await mpage.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts/focus-mobile-tables.png', fullPage: false });
await mctx.close();
await browser.close();
