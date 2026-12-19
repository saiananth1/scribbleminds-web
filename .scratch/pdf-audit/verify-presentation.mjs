import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:4361/app/pdf-presentation/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForTimeout(3000);
console.log('counter after load:', await page.locator('[data-counter]').innerText());
await page.locator('[data-stage]').evaluate(el => el.scrollBy({ top: el.clientHeight * 2 }));
await page.waitForTimeout(600);
console.log('counter after scroll:', await page.locator('[data-counter]').innerText());
// Grammar for one page
await page.goto('http://127.0.0.1:4361/app/pdf-presentation/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(2500);
console.log('status one page:', await page.locator('[data-status]').innerText());
// Failed load keeps previous deck
await page.goto('http://127.0.0.1:4361/app/pdf-presentation/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(2500);
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/corrupt.pdf');
await page.waitForTimeout(2500);
console.log('after corrupt: filename', JSON.stringify(await page.locator('[data-pres-filename]').innerText()), 'figures', await page.locator('.pres-slide-figure').count(), 'counter', JSON.stringify(await page.locator('[data-counter]').innerText()));
await browser.close();
