import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-margins/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
const input = page.locator('input[name=margin]');
// keyboard attempt
await input.click();
await page.keyboard.type('abc');
console.log('typed abc -> value', JSON.stringify(await input.inputValue()));
// programmatic attempt
await input.evaluate((el) => { el.value = 'abc'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
console.log('js abc -> value', JSON.stringify(await input.inputValue()));
await page.locator('[data-wb-run]:visible').first().click();
await page.waitForFunction(() => !!document.querySelector('a[download]') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), { timeout: 60000 });
console.log('meta:', JSON.stringify(await page.locator('[data-wb-meta]').first().innerText().catch(() => '')));
console.log('error:', JSON.stringify(await page.locator('[data-wb-error]:visible').innerText().catch(() => '')));
await browser.close();
