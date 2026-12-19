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

const cases = [
  ['valid+corrupt', [F('s-base-3p.pdf'), path.join(CORPUS, 'corrupt.pdf')]],
  ['corrupt+valid', [path.join(CORPUS, 'corrupt.pdf'), F('s-base-3p.pdf')]],
  ['valid+zero', [F('s-base-3p.pdf'), path.join(CORPUS, 'zero-byte.pdf')]],
  ['valid+notpdf', [F('s-base-3p.pdf'), path.join(CORPUS, 'not-a-pdf.pdf')]],
  ['valid+protected', [F('s-base-3p.pdf'), path.join(CORPUS, 'protected.pdf')]],
];

for (const [name, files] of cases) {
  logs.length = 0;
  console.log(`\n### ${name}`);
  const t0 = Date.now();
  await page.setInputFiles('#wb-pdf-compare-file', files);
  for (let i = 0; i < 20; i += 1) {
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => {
      const err = document.querySelector('[data-wb-error]');
      const meta = document.querySelector('[data-wb-meta]');
      const status = document.querySelector('[data-wb-status]');
      const table = document.querySelector('[data-wb-output] table');
      return {
        err: err && !err.hidden ? err.textContent.trim().slice(0, 160) : '',
        meta: meta && !meta.hidden ? meta.textContent.trim() : '',
        status: status?.textContent.trim() ?? '',
        rows: table ? table.rows.length : 0,
        fileLabel: document.querySelector('[data-wb-file-label]')?.textContent.trim(),
      };
    });
    console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(s));
    if (s.err || s.meta) break;
  }
  console.log('logs:', logs.slice(0, 8).join('\n') || '(none)');
}
await browser.close();
