import { chromium } from 'playwright';
import path from 'node:path';
const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-color-space';
const browser = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
  await page.goto(`${BASE}/app/pdf-color-space/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[type=file]', `${OUT}/encrypted-images.pdf`);
  await page.waitForTimeout(400);
  await page.click('.wb-run-btn');
  await page.waitForTimeout(4000);
  const error = await page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
  const status = await page.locator('[data-wb-status]').first().textContent().catch(() => '');
  const meta = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  const rows = await page.locator('[data-wb-output] table tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
  console.log(`[${label}] encrypted-images.pdf error=${JSON.stringify(error)} status=${JSON.stringify(status)} meta=${JSON.stringify(meta)} rows=${JSON.stringify(rows)} logs=${JSON.stringify(logs)}`);
  await page.screenshot({ path: `${OUT}/encrypted-images-${label}.png`, fullPage: true });
  await page.close();
}
await browser.close();
