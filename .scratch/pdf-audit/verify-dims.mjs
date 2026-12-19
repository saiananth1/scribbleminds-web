import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-page-dimensions/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/rotated.pdf');
await page.waitForTimeout(2500);
const rows = await page.locator('.wb-table tr').allInnerTexts().catch(() => []);
console.log(rows.map(r => r.split('\t').slice(0, 7).join(' | ')).join('\n'));
await browser.close();
