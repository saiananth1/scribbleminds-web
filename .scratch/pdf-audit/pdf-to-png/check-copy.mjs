import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4361/pdf-tools/pdf-to-png/', { waitUntil: 'networkidle' });
const main = await page.locator('main').innerText();
for (const line of main.split('\n').filter((l) => /100 pages|30 pages|20 MB|batches/.test(l))) console.log('-', line.trim());
await browser.close();
