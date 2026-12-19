import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/pdf-tools/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
await page.getByLabel('Pages to export').fill('1-2');
await page.locator('[data-run]').click();
await page.waitForFunction(() => {
  const busy = document.querySelector('form')?.getAttribute('aria-busy') === 'true';
  return !busy && (document.querySelector('[data-results]')?.hidden === false || document.querySelector('[data-error-summary][data-visible]'));
}, null, { timeout: 240000 });
console.log('landing error:', JSON.stringify((await page.locator('[data-error]').textContent() || '').trim()));
console.log('landing links:', await page.locator('[data-result-list] a[download]').count());
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg/shots/landing-sixty-1-2.png', fullPage: false });
await browser.close();
