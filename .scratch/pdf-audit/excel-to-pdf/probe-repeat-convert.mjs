// Reproduce: convert -> Delete result -> convert again.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(60000);
const consoleErrors = [];
const pageErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const budget = await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/budget.xlsx');
const select = () => page.locator('input[type=file]').setInputFiles({ name: 'budget.xlsx', mimeType: XLSX, buffer: budget });
const convert = async (n) => {
  await select();
  await page.waitForSelector('[data-generic-workspace]:not([hidden])');
  await page.locator('[data-run]').click();
  try {
    await page.getByRole('link', { name: /Download PDF budget\.pdf/ }).waitFor({ timeout: 240000 });
    console.log(`convert #${n}: OK`);
    return true;
  } catch {
    console.log(`convert #${n}: FAILED, status="${(await page.locator('[data-status]').innerText()).trim()}", error="${(await page.locator('[data-error]').innerText()).trim()}"`);
    return false;
  }
};
await convert(1);
await page.getByRole('button', { name: /Delete result/ }).click();
await page.waitForTimeout(500);
await convert(2);
console.log('console errors (filtered):', consoleErrors.filter((x) => /memory access|Worker error|Aborted|RuntimeError/.test(x)).slice(0, 5));
console.log('pageErrors:', pageErrors.slice(0, 5));
await browser.close();
