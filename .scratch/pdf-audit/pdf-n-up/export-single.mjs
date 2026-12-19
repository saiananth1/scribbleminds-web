import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
const form = page.locator('form[data-wb-slug="pdf-n-up"]');
await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(1200);
await form.locator('[data-wb-run]').click();
await page.waitForTimeout(2500);
console.log('meta:', (await form.locator('[data-wb-meta]').textContent()).trim());
const exportBtn = form.locator('button', { hasText: 'Export As' }).first();
await exportBtn.click();
await page.waitForTimeout(200);
for (const [kind, ext] of [['Image (.jpg)', 'jpg'], ['Image (.png)', 'png']]) {
  const btn = form.locator('button', { hasText: kind }).first();
  if (!(await btn.isVisible())) { await exportBtn.click(); await page.waitForTimeout(200); }
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  const target = `.scratch/pdf-audit/pdf-n-up/one-page-export.${ext}`;
  await dl.saveAs(target);
  console.log(kind, '->', dl.suggestedFilename(), fs.statSync(target).size);
  await page.waitForTimeout(200);
}
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
