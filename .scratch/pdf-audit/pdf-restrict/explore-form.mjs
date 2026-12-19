import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-restrict/`, { waitUntil: 'networkidle' });
const html = await page.evaluate(() => {
  const form = document.querySelector('form[data-wb-form]') ?? document.querySelector('form');
  return form ? form.outerHTML.replace(/></g, '>\n<') : 'NO FORM';
});
console.log(html.slice(0, 12000));
await browser.close();
