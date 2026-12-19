import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const outDir = path.dirname(new URL(import.meta.url).pathname);
const F = (n) => path.join(outDir, n);
const shot = (n) => path.join(outDir, n);

const browser = await chromium.launch();
for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${BASE}/pdf-tools/pdf-compare/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles([F('s-base-3p.pdf'), F('s-one-page-changed.pdf')]);
  await page.waitForTimeout(3000);
  const snap = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const err = q('[data-wb-error]');
    const meta = q('[data-wb-meta]');
    return {
      error: err && !err.hidden ? err.textContent.trim() : '',
      meta: meta && !meta.hidden ? meta.textContent.trim() : '',
      rows: document.querySelectorAll('[data-wb-output] table tr').length,
      overflow: { doc: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth },
    };
  });
  console.log(`landing ${name}:`, JSON.stringify(snap), '| logs:', logs.join(' | ') || '(none)');
  await page.screenshot({ path: shot(`landing-${name}-result.png`), fullPage: true });
  await page.close();
}
await browser.close();
