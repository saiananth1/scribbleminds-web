import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const requests = [];
page.on('request', (r) => { if (/processor|suite|pdf-to-jpg|export-pages/.test(r.url())) requests.push(r.url()); });
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
await page.getByLabel('Pages to export').fill('1-2');
await page.locator('[data-run]').click();
await page.waitForFunction(() => {
  const busy = document.querySelector('form')?.getAttribute('aria-busy') === 'true';
  return !busy && (document.querySelector('[data-results]')?.hidden === false || document.querySelector('[data-error-summary][data-visible]'));
}, null, { timeout: 240000 });
console.log('app error:', JSON.stringify((await page.locator('[data-error]').textContent() || '').trim()));
console.log('app names:', await page.locator('[data-result-list] a[download]').evaluateAll((els) => els.map((e) => e.getAttribute('download'))));
console.log('requests:', requests.filter((v, i, a) => a.indexOf(v) === i));
await browser.close();
