import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto((process.env.BASE ?? 'http://127.0.0.1:4361') + '/app/csv-to-pdf/', { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'ragged.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button, main a[href], main input')].map((el) => ({
  tag: el.tagName, text: (el.innerText || '').trim(), aria: el.getAttribute('aria-label'), title: el.getAttribute('title'),
  role: el.getAttribute('role'), href: el.getAttribute('href'), download: el.getAttribute('download'), type: el.getAttribute('type'),
  visible: !!el.offsetParent,
}))), null, 1));
await browser.close();
