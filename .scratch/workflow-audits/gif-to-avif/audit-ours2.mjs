import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
await page.goto('http://127.0.0.1:4321/app/gif-to-avif/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').first().setInputFiles('.scratch/workflow-audits/gif-to-avif/not-an-image.txt');
await page.waitForTimeout(2000);
const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
console.log('INVALID STATE:', t.slice(0, 700));
await browser.close();
