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

// stub window.print to detect the call
await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed += 1; }; });

await form.locator('[data-wb-run]').click();
await page.waitForTimeout(2500);
console.log('meta:', (await form.locator('[data-wb-meta]').textContent()).trim());

const printBtn = form.locator('[data-compress-icons] button[aria-label^="Print"]');
const deleteBtn = form.locator('[data-compress-icons] button[aria-label^="Delete"]');
console.log('print btn:', await printBtn.count(), 'delete btn:', await deleteBtn.count());
await printBtn.click();
await page.waitForTimeout(300);
console.log('window.print calls:', await page.evaluate(() => window.__printed));

// export jpg for a single page file to check single-file export
const exportBtn = form.locator('button', { hasText: 'Export As' }).first();
await exportBtn.click();
await page.waitForTimeout(200);
const jpgBtn = form.locator('button', { hasText: 'Image (.jpg)' }).first();
const [dl] = await Promise.all([page.waitForEvent('download'), jpgBtn.click()]);
await dl.saveAs('.scratch/pdf-audit/pdf-n-up/export-simple-jpg.jpg');
console.log('jpg export:', dl.suggestedFilename(), fs.statSync('.scratch/pdf-audit/pdf-n-up/export-simple-jpg.jpg').size);

await exportBtn.click();
await page.waitForTimeout(200);
const pngBtn = form.locator('button', { hasText: 'Image (.png)' }).first();
const [dl2] = await Promise.all([page.waitForEvent('download'), pngBtn.click()]);
await dl2.saveAs('.scratch/pdf-audit/pdf-n-up/export-simple-png.bin');
console.log('png export:', dl2.suggestedFilename(), fs.statSync('.scratch/pdf-audit/pdf-n-up/export-simple-png.bin').size);

// delete result
await deleteBtn.click();
await page.waitForTimeout(500);
console.log('after delete: actions count', await form.locator('[data-wb-actions] a').count(), 'run visible', await form.locator('[data-wb-run]').isVisible(), 'preview pages', await form.locator('[data-wb-preview] .preview-page').count());
await page.screenshot({ path: '.scratch/pdf-audit/pdf-n-up/controls-after-delete.png' });

console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
