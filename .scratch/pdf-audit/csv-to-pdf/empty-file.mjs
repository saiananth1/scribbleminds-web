import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.goto((process.env.BASE ?? 'http://127.0.0.1:4361') + '/app/csv-to-pdf/', { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'empty.csv', mimeType: 'text/csv', buffer: Buffer.alloc(0) });
await page.waitForTimeout(1500);
console.log('AFTER EMPTY', JSON.stringify(await page.evaluate(() => document.querySelector('main')?.innerText)));
console.log('BUTTONS', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button')].map((b) => b.innerText.trim()))));
await page.screenshot({ path: '.scratch/pdf-audit/csv-to-pdf/screens/empty-file.png', fullPage: true });
await browser.close();
