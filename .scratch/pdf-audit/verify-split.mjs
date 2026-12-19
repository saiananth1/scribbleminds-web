import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/split-pdf/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForTimeout(1800);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click();
await page.locator('a[download]').first().waitFor({ timeout: 60000 });
console.log('after run: downloads', await page.locator('[data-downloads] li, [data-wb-actions] a').count());
await page.getByRole('button', { name: /Break after page 2/ }).click();
await page.waitForTimeout(800);
console.log('after break click: downloads', await page.locator('[data-downloads] li, [data-wb-actions] a').count(), '| run visible:', await page.locator('[data-run]:visible, [data-wb-run]:visible').count());
// fractional per
await page.locator('select[name=mode]').selectOption('every-n').catch(() => {});
await page.locator('input[name=per]').fill('2.5').catch(() => {});
await page.waitForTimeout(800);
console.log('preview:', JSON.stringify((await page.locator('[data-split-preview]').innerText().catch(() => '')).slice(0, 120)));
await browser.close();
