import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

await page.setInputFiles('#wb-pdf-compare-file', [F('s-base-3p.pdf'), F('s-identical.pdf')]);
for (const ms of [300, 800, 1500, 3000, 5000]) {
  await page.waitForTimeout(ms === 300 ? 300 : ms - 0);
  const s = await page.evaluate(() => ({
    status: document.querySelector('[data-wb-status]')?.textContent,
    meta: document.querySelector('[data-wb-meta]')?.textContent,
    clearBtn: (() => { const b = document.querySelector('[data-wb-clear]'); if (!b) return 'missing'; const cs = getComputedStyle(b); const r = b.getBoundingClientRect(); return { hidden: b.hidden, display: cs.display, vis: cs.visibility, w: r.width, h: r.height }; })(),
    runBtn: (() => { const b = document.querySelector('[data-wb-run]'); const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, disabled: b.disabled }; })(),
    reset: (() => { const b = document.querySelector('[data-app-reset]'); if (!b) return 'missing'; const r = b.getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
  }));
  console.log(ms, JSON.stringify(s));
}
await page.screenshot({ path: path.join(outDir, 'debug-after-valid.png'), fullPage: true });
await browser.close();
