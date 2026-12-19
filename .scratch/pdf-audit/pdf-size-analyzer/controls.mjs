import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const events = [];
page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page.on('pageerror', (e) => events.push('pageerror: ' + e.message));

await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
const emptyButtons = await page.locator('button:visible, a:visible').evaluateAll((els) => els.map((el) => ({ text: el.textContent?.trim().slice(0, 60), cls: String(el.className).slice(0, 60), attrs: [...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-')).join(',') })));
console.log('EMPTY STATE:', JSON.stringify(emptyButtons, null, 1));

await page.locator('input[type=file][data-wb-file]').setInputFiles('.scratch/pdf-edge-corpus/files/images.pdf');
await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table'), null, { timeout: 20000 });
await page.waitForTimeout(500);
const loadedButtons = await page.locator('button:visible, a:visible').evaluateAll((els) => els.map((el) => ({ text: el.textContent?.trim().slice(0, 60), cls: String(el.className).slice(0, 60), attrs: [...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-')).join(',') })));
console.log('LOADED STATE:', JSON.stringify(loadedButtons, null, 1));

const zoom = await page.evaluate(() => ({
  zoomIn: document.querySelectorAll('[data-zoom-in]').length,
  zoomOut: document.querySelectorAll('[data-zoom-out]').length,
  zoomFit: document.querySelectorAll('[data-zoom-fit]').length,
  zoomLabel: document.querySelector('[data-zoom]')?.textContent,
}));
console.log('zoom controls:', zoom);

// Exercise the zoom controls and check they do something sane.
for (const [sel, label] of [['[data-zoom-in]', 'zoom in'], ['[data-zoom-in]', 'zoom in again'], ['[data-zoom-out]', 'zoom out'], ['[data-zoom-fit]', 'fit']]) {
  const btn = page.locator(sel).first();
  if (!(await btn.isVisible().catch(() => false))) continue;
  const before = await page.locator('[data-zoom]').first().textContent();
  await btn.click();
  await page.waitForTimeout(250);
  const after = await page.locator('[data-zoom]').first().textContent();
  console.log(`${label}: ${before} -> ${after}`);
}
console.log('events:', events.length ? events : 'none');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-size-analyzer/shots/controls-desktop.png', fullPage: false });
await browser.close();
