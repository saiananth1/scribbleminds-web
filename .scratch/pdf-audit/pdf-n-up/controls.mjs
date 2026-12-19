import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
const form = page.locator('form[data-wb-slug="pdf-n-up"]');
await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(1200);

const zoomLabel = form.locator('[data-zoom-label]');
const minus = form.locator('[data-zoom-out]');
const plus = form.locator('[data-zoom-in]');
const fit = form.locator('[data-zoom-fit]');
console.log('initial zoom:', await zoomLabel.textContent());
await minus.click(); await page.waitForTimeout(150);
console.log('after −:', await zoomLabel.textContent());
await minus.click(); await page.waitForTimeout(150);
console.log('after −−:', await zoomLabel.textContent());
await plus.click(); await page.waitForTimeout(150);
console.log('after +:', await zoomLabel.textContent());
await fit.click(); await page.waitForTimeout(250);
console.log('after Fit:', await zoomLabel.textContent());

await form.locator('[data-wb-run]').click();
await page.waitForTimeout(2500);

const iconButtons = form.locator('[data-wb-actions] button');
console.log('icon buttons:', await iconButtons.evaluateAll((els) => els.map((e) => ({ aria: e.getAttribute('aria-label'), title: e.getAttribute('title'), html: e.innerHTML.slice(0, 120), visible: e.getBoundingClientRect().width > 0 }))));

const exportBtn = form.locator('button', { hasText: 'Export As' }).first();
if (await exportBtn.isVisible()) {
  await exportBtn.click();
  await page.waitForTimeout(300);
  for (const kind of ['Image (.jpg)', 'Image (.png)']) {
    const btn = form.locator('button', { hasText: kind }).first();
    if (await btn.isVisible()) {
      const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
      const target = `.scratch/pdf-audit/pdf-n-up/export-${kind.includes('jpg') ? 'jpg' : 'png'}.${kind.includes('jpg') ? 'jpg' : 'png'}`;
      await dl.saveAs(target);
      console.log('exported', kind, '->', target, fs.statSync(target).size, 'bytes');
    } else console.log(kind, 'not visible');
  }
} else console.log('Export As not visible');

// Upload again
await form.locator('button', { hasText: 'Upload again' }).first().click();
await page.waitForTimeout(600);
console.log('stage after upload again:', await form.getAttribute('data-wb-stage'));
console.log('file input visible again:', await form.locator('input[type=file]').isVisible());

console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
