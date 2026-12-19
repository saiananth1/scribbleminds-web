import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('requestfailed', (r) => console.log('requestfailed:', r.url(), r.failure()?.errorText));
await page.goto((process.env.BASE ?? 'http://127.0.0.1:4361') + '/app/csv-to-pdf/', { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'ragged.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b,c\n1,2\n3,4,5,6\n') });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
await page.waitForTimeout(3000);
console.log('AFTER CONVERT', JSON.stringify(await page.evaluate(() => document.querySelector('main')?.innerText)));
console.log('LINKS', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main a[href], main button')].map((el) => ({ tag: el.tagName, text: (el.innerText || '').trim().slice(0, 80), href: el.getAttribute('href'), download: el.getAttribute('download') }))), null, 1));
await page.screenshot({ path: '.scratch/pdf-audit/csv-to-pdf/screens/after-convert.png', fullPage: true });
await browser.close();
