import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.evaluate(() => {
  window.__statusSet = [];
  const el = document.querySelector('[data-wb-status]');
  const desc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  Object.defineProperty(el, 'textContent', {
    configurable: true,
    get() { return desc.get.call(this); },
    set(v) {
      window.__statusSet.push({
        value: v,
        meta: document.querySelector('[data-wb-meta]')?.textContent ?? '',
        err: document.querySelector('[data-wb-error]')?.textContent ?? '',
        rows: document.querySelectorAll('[data-wb-output] table tr').length,
        stack: (new Error().stack || '').split('\n').slice(1, 9).join('\n'),
      });
      desc.set.call(this, v);
    },
  });
});
await page.setInputFiles('#wb-pdf-compare-file', [F('s-base-3p.pdf'), F('s-identical.pdf')]);
await page.waitForTimeout(3000);
const sets = await page.evaluate(() => window.__statusSet);
console.log(JSON.stringify(sets, null, 2));
await browser.close();
