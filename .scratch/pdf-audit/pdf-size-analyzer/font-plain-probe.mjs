import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-size-analyzer/', { waitUntil: 'networkidle' });
await page.locator('input[type=file][data-wb-file]').setInputFiles('.scratch/pdf-audit/pdf-size-analyzer/embedded-font-plain.pdf');
await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table'), null, { timeout: 20000 });
await page.waitForTimeout(500);
console.log(await page.locator('.wb-pdf-result').first().innerText());
await browser.close();
