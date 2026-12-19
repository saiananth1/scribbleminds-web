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

// Upload again should open a file chooser
const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
await form.locator('[data-upload-again]').click();
const chooser = await chooserPromise;
console.log('Upload again opens file chooser:', Boolean(chooser));
if (chooser) {
  await chooser.setFiles('.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
  await page.waitForTimeout(1500);
  console.log('after choosing new file, preview pages:', await form.locator('[data-wb-preview] .preview-page').count());
}

await form.locator('select#wb-pdf-n-up-perPage').selectOption('4');
await form.locator('[data-wb-run]').click();
await page.waitForTimeout(3000);
console.log('meta 4-up:', await form.locator('[data-wb-meta]').textContent());
console.log('actions html:', await form.locator('[data-wb-actions]').innerHTML());
const actionsParent = await form.locator('[data-wb-actions]').evaluate((el) => el.parentElement.outerHTML.slice(0, 4000));
console.log('actions parent html:', actionsParent);

// Reopen Export As and click png
const exportBtn = form.locator('button', { hasText: 'Export As' }).first();
await exportBtn.click();
await page.waitForTimeout(300);
const pngBtn = form.locator('button', { hasText: 'Image (.png)' }).first();
console.log('png visible:', await pngBtn.isVisible());
if (await pngBtn.isVisible()) {
  const [dl] = await Promise.all([page.waitForEvent('download'), pngBtn.click()]);
  await dl.saveAs('.scratch/pdf-audit/pdf-n-up/export-png.png');
  console.log('png download:', dl.suggestedFilename(), fs.statSync('.scratch/pdf-audit/pdf-n-up/export-png.png').size);
}

// Change perPage after result: does run come back?
console.log('run visible after result:', await form.locator('[data-wb-run]').isVisible());
await form.locator('select#wb-pdf-n-up-perPage').selectOption('2');
await page.waitForTimeout(400);
console.log('run visible after changing select:', await form.locator('[data-wb-run]').isVisible());
console.log('error:', await form.locator('[data-wb-error]').textContent());

// Corrupt file flow: error then recover with valid file
await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/corrupt.pdf');
await page.waitForTimeout(800);
console.log('corrupt stage:', await form.getAttribute('data-wb-stage'));
await form.locator('[data-wb-run]').click().catch(() => {});
await page.waitForTimeout(1500);
console.log('corrupt error:', await form.locator('[data-wb-error]').textContent());
console.log('corrupt preview pages:', await form.locator('[data-wb-preview] .preview-page').count());
await page.screenshot({ path: '.scratch/pdf-audit/pdf-n-up/controls-corrupt-error.png' });
await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(1000);
console.log('recovered stage:', await form.getAttribute('data-wb-stage'), 'error now:', await form.locator('[data-wb-error]').textContent());

console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
