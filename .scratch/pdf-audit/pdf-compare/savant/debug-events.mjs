import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => logs.push(`console.${m.type()}: ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

await page.evaluate(() => {
  window.__events = [];
  const t0 = performance.now();
  const stamp = () => ((performance.now() - t0) / 1000).toFixed(2);
  const record = (kind, text) => window.__events.push(`${stamp()}s ${kind}: ${String(text).slice(0, 200)}`);
  const status = document.querySelector('[data-wb-status]');
  const err = document.querySelector('[data-wb-error]');
  const meta = document.querySelector('[data-wb-meta]');
  const out = document.querySelector('[data-wb-output]');
  for (const [name, el] of [['status', status], ['error', err], ['meta', meta], ['output', out]]) {
    new MutationObserver(() => record(name, el.textContent?.trim() ?? `(children ${el.children.length})`)).observe(el, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }
  record('init', 'observers installed');
});

async function runCase(name, files) {
  logs.length = 0;
  await page.evaluate(() => { window.__events = []; const s = document.querySelector('[data-wb-status]'); if (s) s.textContent = ''; });
  console.log(`\n### ${name}`);
  await page.setInputFiles('#wb-pdf-compare-file', files);
  await page.waitForTimeout(6000);
  const ev = await page.evaluate(() => window.__events);
  console.log(ev.join('\n') || '(no DOM events)');
  console.log('logs:', logs.filter((l) => !l.includes('vite')).slice(0, 10).join('\n') || '(none)');
}

await runCase('valid+valid', [F('s-base-3p.pdf'), F('s-identical.pdf')]);
await runCase('valid+corrupt', [F('s-base-3p.pdf'), path.join(CORPUS, 'corrupt.pdf')]);
await runCase('valid+zero', [F('s-base-3p.pdf'), path.join(CORPUS, 'zero-byte.pdf')]);
await runCase('valid+protected', [F('s-base-3p.pdf'), path.join(CORPUS, 'protected.pdf')]);

await browser.close();
