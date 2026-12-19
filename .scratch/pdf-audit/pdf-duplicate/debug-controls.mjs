import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-duplicate';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', m => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', e => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', r => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
await page.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(300);
await page.locator('[data-wb-run]').click();
await page.waitForSelector('[data-wb-meta]:not([hidden])', { timeout: 60000 });
console.log('meta:', await page.locator('[data-wb-meta]').textContent());

// Upload again
const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'filechooser', (e) => 'no filechooser: ' + e.message.split('\n')[0]);
await page.locator('[data-upload-again]').click();
console.log('upload-again:', await chooserPromise);

// Print
console.log('--- print ---');
await page.locator('.editor-secondary-row').getByRole('button', { name: /^Print result/ }).click();
for (let i = 0; i < 40; i += 1) {
  await page.waitForTimeout(1000);
  const status = await page.locator('[data-wb-status]').textContent();
  const err = await page.locator('[data-wb-error]').textContent();
  console.log(i + 1, 's status:', JSON.stringify(status), 'err:', JSON.stringify(err), 'printroot:', await page.locator('[data-pdf-print-root]').count());
  if (/Print dialog requested|could not be printed/i.test(status) || err) break;
}
console.log('window.print test:', await page.evaluate(() => { const t = performance.now(); window.print(); return performance.now() - t; }));
console.log('logs:', JSON.stringify(logs));
await browser.close();
