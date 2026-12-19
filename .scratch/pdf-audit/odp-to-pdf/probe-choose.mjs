import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (m) => console.log('console:', m.type(), m.text()));
page.on('pageerror', (e) => console.log('pageerror:', String(e)));
await page.goto(`${BASE}/app/odp-to-pdf/`, { waitUntil: 'networkidle' });
console.log('choose count', await page.getByRole('button', { name: 'Choose ODP', exact: true }).count());
console.log('choose disabled', await page.getByRole('button', { name: 'Choose ODP', exact: true }).isDisabled());
try {
  const picker = page.waitForEvent('filechooser', { timeout: 5000 });
  await page.getByRole('button', { name: 'Choose ODP', exact: true }).click();
  const chooser = await picker;
  console.log('filechooser fired, multiple:', chooser.isMultiple());
} catch (e) {
  console.log('filechooser FAILED', String(e).slice(0, 300));
}
await browser.close();
