import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(30000);
page.on('console', (m) => console.log('console:', m.type(), m.text()));
page.on('pageerror', (e) => console.log('pageerror:', String(e)));
await page.goto(`${BASE}/app/odp-to-pdf/`, { waitUntil: 'networkidle' });

async function choose(name, buffer, mime) {
  await page.locator('input[type=file]').setInputFiles({ name, mimeType: mime, buffer });
}
await choose('fake.odp', Buffer.from('not a zip package at all'), 'application/vnd.oasis.opendocument.presentation');
await page.locator('[data-run]').click();
await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: 60000 });
console.log('error:', (await page.locator('[data-error]').innerText()).trim());
await page.locator('[data-clear]').click();
console.log('after clear, workspace hidden:', await page.locator('[data-generic-workspace]').isHidden());
console.log('choose disabled:', await page.getByRole('button', { name: 'Choose ODP', exact: true }).isDisabled());
try {
  const picker = page.waitForEvent('filechooser', { timeout: 5000 });
  await page.getByRole('button', { name: 'Choose ODP', exact: true }).click();
  const chooser = await picker;
  console.log('filechooser fired after sequence, multiple:', chooser.isMultiple());
} catch (e) {
  console.log('filechooser FAILED after sequence', String(e).slice(0, 300));
}
await browser.close();
