import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
await page.goto(`${BASE}/pdf-tools/pdf-color-space/`, { waitUntil: 'networkidle' });
const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)))]);
const results = [];
for (const href of hrefs) {
  try { const res = await page.request.get(href); results.push([href, res.status()]); } catch (e) { results.push([href, 'ERR ' + e.message]); }
}
console.log(JSON.stringify(results, null, 1));
console.log('LOGS', JSON.stringify(logs));
await browser.close();
