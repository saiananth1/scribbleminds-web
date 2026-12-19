import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.setInputFiles('#wb-pdf-compare-file', [F('s-base-3p.pdf'), F('s-identical.pdf')]);
await page.waitForTimeout(2500);
const dump = await page.evaluate(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const el = (e) => ({ tag: e.tagName.toLowerCase(), cls: e.className?.toString?.().slice(0, 100), text: (e.textContent || '').trim().slice(0, 60), aria: e.getAttribute('aria-label'), title: e.getAttribute('title'), role: e.getAttribute('role'), id: e.id });
  return {
    buttons: [...document.querySelectorAll('button, [role=button], a[href]')].filter(vis).map(el),
    inputs: [...document.querySelectorAll('input, select, textarea')].filter(vis).map(el),
    previewChildren: [...(document.querySelector('[data-wb-preview]')?.querySelectorAll('*') || [])].filter(vis).slice(0, 40).map((e) => `${e.tagName.toLowerCase()}.${e.className?.toString?.().split(' ')[0] || ''} ${(e.textContent || '').trim().slice(0, 30)}`),
    regions: [...document.querySelectorAll('[role], section, nav, main, header, footer, aside')].filter(vis).map(el).slice(0, 60),
  };
});
console.log(JSON.stringify(dump, null, 2));
await browser.close();
