import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);
const C = (n) => path.join(CORPUS, n);
const shot = (n) => path.join(outDir, n);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const state = () => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const err = q('[data-wb-error]');
  const meta = q('[data-wb-meta]');
  return {
    error: err && !err.hidden ? err.textContent.trim() : '',
    status: q('[data-wb-status]')?.textContent.trim() ?? '',
    meta: meta && !meta.hidden ? meta.textContent.trim() : '',
    rows: [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim())),
    label: q('[data-wb-file-label]')?.textContent?.trim() ?? '',
  };
});

async function reset() {
  const r = page.locator('[data-app-reset]');
  if (await r.isVisible().catch(() => false)) { await r.click(); await page.waitForTimeout(300); }
}

// 1. Silent auto-run failure
await page.setInputFiles('#wb-pdf-compare-file', [F('s-base-3p.pdf'), C('corrupt.pdf')]);
await page.waitForTimeout(4000);
console.log('silent before Run:', JSON.stringify(await state()));
await page.screenshot({ path: shot('bug-silent-error-before-run.png'), fullPage: true });
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(1500);
console.log('after Run:', JSON.stringify(await state()));
await page.screenshot({ path: shot('bug-silent-error-after-run.png'), fullPage: true });

// 2. Extra blank page treated as same text
await reset();
await page.setInputFiles('#wb-pdf-compare-file', [F('s-base-3p.pdf'), F('s-extra-blank-page.pdf')]);
await page.waitForTimeout(3000);
console.log('extra blank page:', JSON.stringify(await state()));
await page.screenshot({ path: shot('bug-blank-extra-page.png'), fullPage: true });

// 3. Corpus blank pages missing from B reported as same text
await reset();
await page.setInputFiles('#wb-pdf-compare-file', [C('blank-mixed.pdf'), C('scanned.pdf')]);
await page.waitForTimeout(3000);
console.log('blank-mixed vs scanned:', JSON.stringify(await state()));
await page.screenshot({ path: shot('bug-blank-mixed-vs-scanned.png'), fullPage: true });

// 4. Three files: third silently ignored
await reset();
await page.setInputFiles('#wb-pdf-compare-file', [F('s-base-3p.pdf'), F('s-identical.pdf'), F('s-one-word-changed.pdf')]);
await page.waitForTimeout(3000);
console.log('three files:', JSON.stringify(await state()));
await page.screenshot({ path: shot('bug-three-files.png'), fullPage: true });

console.log('console/pageerror logs:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
