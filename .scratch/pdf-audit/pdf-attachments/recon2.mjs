import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-attachments/`, { waitUntil: 'networkidle' });
console.log('INITIAL BODY:', (await page.locator('main').innerText()).slice(0, 1500));
const formHtml = await page.locator('form').first().evaluate((f) => f.outerHTML);
console.log('FORM HTML:', formHtml.slice(0, 4000));
await browser.close();
