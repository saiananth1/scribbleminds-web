import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('PAGE ERROR:', String(e).slice(0, 400)));
await page.goto(`${BASE}/app/pdf-restrict/`, { waitUntil: 'networkidle' });
const controls = await page.evaluate(() => [...document.querySelectorAll('[data-wb-field], [data-wb-run], [data-wb-file]')].map((el) => ({
  tag: el.tagName, type: el.getAttribute('type'), id: el.id, name: el.getAttribute('name'), checked: el.checked ?? null, hidden: el.hidden, required: el.required,
})));
console.log(JSON.stringify(controls, null, 2));
console.log('H1:', await page.locator('h1').first().textContent());
console.log('button:', await page.locator('[data-wb-run]').textContent());
const body = await page.locator('main').innerText();
console.log('MAIN TEXT:', body.slice(0, 1200));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-restrict/explore-app-desktop.png', fullPage: true });
await browser.close();
