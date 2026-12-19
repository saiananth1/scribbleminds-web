import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const out = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-html/fixtures/zero-pages.pdf';
const doc = await PDFDocument.create();
fs.writeFileSync(out, await doc.save());

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').setInputFiles(out);
await page.waitForTimeout(2500);
const convert = page.getByRole('button', { name: /Convert to HTML/i }).first();
console.log('convert visible after zero-pages upload:', await convert.isVisible().catch(() => false));
console.log('error after upload:', JSON.stringify((await page.locator('[data-wb-error]').innerText().catch(() => '')).trim()));
if (await convert.isVisible().catch(() => false)) {
  await convert.click();
  await page.waitForTimeout(2000);
  console.log('output:', JSON.stringify((await page.locator('[data-wb-output]').innerText().catch(() => '')).slice(0, 300)));
  console.log('error after convert:', JSON.stringify((await page.locator('[data-wb-error]').innerText().catch(() => '')).trim()));
}
console.log('logs:', logs.length ? logs.join('\n') : '(none)');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-to-html/zero-pages.png' });
await browser.close();
