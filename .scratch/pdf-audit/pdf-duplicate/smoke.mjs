import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', e => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', r => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
await page.waitForSelector('input[type=file]', { state: 'attached' });
console.log('title:', await page.title());
console.log('h1:', await page.locator('h1').first().textContent());
const fileInput = page.locator('input[type=file]');
await fileInput.setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(300);
console.log('stage:', await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage'));
console.log('file label:', await page.locator('[data-wb-file-label]').textContent());
console.log('run visible:', await page.locator('[data-wb-run]').isVisible());
await page.locator('[data-wb-run]').click();
await page.waitForSelector('[data-wb-meta]:not([hidden])', { timeout: 60000 });
console.log('meta:', await page.locator('[data-wb-meta]').textContent());
console.log('stamp title:', await page.locator('.wb-stamp-title').textContent());
const links = await page.locator('[data-wb-actions] a').all();
for (const l of links) console.log('link:', await l.getAttribute('aria-label'), await l.textContent());
const secondary = page.locator('.wb-pdf-result .editor-secondary-row');
console.log('secondary visible:', await secondary.isVisible());
console.log('secondary buttons:', await secondary.locator('button').allTextContents());
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-wb-actions] a').first().click(),
]);
console.log('download name:', download.suggestedFilename());
await download.saveAs('.scratch/pdf-audit/pdf-duplicate/downloads/smoke-simple-3p.pdf');
console.log('logs:', JSON.stringify(logs, null, 2));
await browser.close();
