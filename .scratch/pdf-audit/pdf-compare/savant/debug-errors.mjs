import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const state = () => page.evaluate(() => {
  const err = document.querySelector('[data-wb-error]');
  const meta = document.querySelector('[data-wb-meta]');
  return {
    err: err && !err.hidden ? err.textContent.trim() : '',
    meta: meta && !meta.hidden ? meta.textContent.trim() : '',
    status: document.querySelector('[data-wb-status]')?.textContent.trim() ?? '',
    rows: document.querySelectorAll('[data-wb-output] table tr').length,
  };
});

async function caseRun(name, files, thenRun = false) {
  logs.length = 0;
  await page.setInputFiles('#wb-pdf-compare-file', files);
  await page.waitForTimeout(2500);
  const auto = await state();
  let afterRun = null;
  if (thenRun) {
    await page.locator('[data-wb-run]').click();
    await page.waitForTimeout(2500);
    afterRun = await state();
  }
  console.log(`\n### ${name}\n auto: ${JSON.stringify(auto)}${afterRun ? `\n after Run click: ${JSON.stringify(afterRun)}` : ''}\n logs: ${logs.join(' | ') || '(none)'}`);
}

await caseRun('valid+corrupt', [F('s-base-3p.pdf'), path.join(CORPUS, 'corrupt.pdf')], true);
await caseRun('valid+zero', [F('s-base-3p.pdf'), path.join(CORPUS, 'zero-byte.pdf')], true);
await caseRun('valid+notpdf', [F('s-base-3p.pdf'), path.join(CORPUS, 'not-a-pdf.pdf')], true);
await caseRun('valid+protected', [F('s-base-3p.pdf'), path.join(CORPUS, 'protected.pdf')], true);
await caseRun('single valid file', [F('s-base-3p.pdf')], true);

// Clear then Run with no files
await page.locator('[data-wb-clear]').click();
await page.waitForTimeout(200);
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(2000);
console.log('\n### no files + Run click:', JSON.stringify(await state()));

await browser.close();
