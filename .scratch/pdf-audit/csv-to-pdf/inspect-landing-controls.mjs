import { chromium } from 'playwright';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${base}/pdf-tools/csv-to-pdf/`, { waitUntil: 'networkidle' });
console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button, main summary, main details, main a[href], main input, main select, main textarea')].map((el) => ({
  tag: el.tagName, type: el.getAttribute('type'), text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 50), href: el.getAttribute('href'), open: el.hasAttribute('open') ? el.open : undefined,
})).filter((x) => x.text || x.tag === 'INPUT')), null, 1));
await browser.close();
