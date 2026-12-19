import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
await page.goto(`${BASE}/app/pdf-compare/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);

const files = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf'];
for (const name of files) {
  logs.length = 0;
  const reset = page.locator('[data-app-reset]');
  if (await reset.isVisible().catch(() => false)) { await reset.click(); await page.waitForTimeout(200); }
  const p = path.join(CORPUS, name);
  await page.setInputFiles('#wb-pdf-compare-file', [p, p]);
  let snap;
  const t0 = Date.now();
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(250);
    snap = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const err = q('[data-wb-error]');
      const meta = q('[data-wb-meta]');
      return {
        error: err && !err.hidden ? err.textContent.trim() : '',
        meta: meta && !meta.hidden ? meta.textContent.trim() : '',
        rows: document.querySelectorAll('[data-wb-output] table tr').length,
        status: q('[data-wb-status]')?.textContent.trim() ?? '',
      };
    });
    if (snap.meta || snap.error) break;
  }
  console.log(name.padEnd(16), ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(snap), logs.length ? 'LOGS: ' + logs.join(' | ') : '');
}
await browser.close();
