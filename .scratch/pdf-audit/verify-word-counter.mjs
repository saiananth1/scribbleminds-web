import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-word-counter/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/protected.pdf');
await page.waitForTimeout(3000);
console.log('alerts:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').slice(0, 140)));
await browser.close();
