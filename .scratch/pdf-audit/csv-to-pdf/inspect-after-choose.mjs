import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.goto(base + '/app/csv-to-pdf/', { waitUntil: 'networkidle' });
console.log('BEFORE', JSON.stringify(await page.evaluate(() => document.querySelector('main')?.innerText)));
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'ragged.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b,c\n1,2\n3,4,5,6\n') });
await page.waitForTimeout(800);
console.log('AFTER', JSON.stringify(await page.evaluate(() => document.querySelector('main')?.innerText)));
console.log('CONTROLS', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button, main input, main a[href], main select')].map((el) => ({ tag: el.tagName, type: el.type, text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 60), href: el.getAttribute('href'), disabled: !!el.disabled }))), null, 1));
await page.screenshot({ path: '.scratch/pdf-audit/csv-to-pdf/screens/after-choose.png', fullPage: true });
await browser.close();
