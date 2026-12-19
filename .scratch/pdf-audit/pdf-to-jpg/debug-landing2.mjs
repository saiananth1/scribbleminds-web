import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const requests = [];
page.on('request', (r) => { if (/processor|suite|pdf-to-jpg|export-pages/.test(r.url())) requests.push(r.url()); });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
await page.goto('http://127.0.0.1:4361/pdf-tools/pdf-to-jpg/');
const formInfo = await page.evaluate(() => {
  const f = document.querySelector('form');
  return { browserTool: f?.dataset.browserTool?.slice(0, 200), converterWorkspace: f?.hasAttribute('data-converter-workspace'), generic: !!document.querySelector('[data-generic-workspace]'), pdfWorkspace: !!document.querySelector('[data-pdf-workspace], pdf-workspace') };
});
console.log('form:', JSON.stringify(formInfo));
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
await page.getByLabel('Pages to export').fill('1-2');
await page.locator('[data-run]').click();
await page.waitForFunction(() => {
  const busy = document.querySelector('form')?.getAttribute('aria-busy') === 'true';
  return !busy && (document.querySelector('[data-results]')?.hidden === false || document.querySelector('[data-error-summary][data-visible]'));
}, null, { timeout: 240000 });
console.log('error:', JSON.stringify((await page.locator('[data-error]').textContent() || '').trim()));
console.log('names:', await page.locator('[data-result-list] a[download]').evaluateAll((els) => els.map((e) => e.getAttribute('download'))));
console.log('requests:', requests);
await browser.close();
