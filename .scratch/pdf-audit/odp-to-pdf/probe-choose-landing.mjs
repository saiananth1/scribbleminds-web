import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
page.on('pageerror', (e) => console.log('pageerror:', String(e)));
await page.goto(`${BASE}/pdf-tools/odp-to-pdf/`, { waitUntil: 'networkidle' });
console.log('buttons:', await page.getByRole('button', { name: 'Choose ODP', exact: true }).count());
console.log('inputs:', await page.evaluate(() => [...document.querySelectorAll('input[type=file]')].map((el) => ({ outer: el.outerHTML.slice(0, 200), connected: el.isConnected }))));
try {
  const picker = page.waitForEvent('filechooser', { timeout: 8000 });
  await page.getByRole('button', { name: 'Choose ODP', exact: true }).click();
  const chooser = await picker;
  console.log('filechooser fired on landing');
  await chooser.setFiles({ name: 'slides.odp', mimeType: 'application/vnd.oasis.opendocument.presentation', buffer: Buffer.from(await (await import('node:fs/promises')).readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/slides.odp')) });
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 10000 });
  console.log('workspace visible after choose on landing');
} catch (e) {
  console.log('FAILED on landing:', String(e).slice(0, 500));
}
await browser.close();
