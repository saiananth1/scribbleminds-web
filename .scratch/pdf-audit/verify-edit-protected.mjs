import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/edit-pdf/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/protected.pdf');
await page.waitForTimeout(2500);
console.log('pick error:', JSON.stringify(await page.locator('[data-pick-error]').innerText().catch(() => 'missing')));
await browser.close();
