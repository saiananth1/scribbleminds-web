import { chromium } from 'playwright';
import { BASE, fixture } from './lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (m) => console.log('console', m.type(), m.text()));
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(BASE + '/pdf-tools/merge-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDFs', exact: true }).click()]);
await chooser.setFiles([fixture('simple-3p.pdf'), fixture('not-a-pdf.pdf')]);
await page.waitForFunction(() => {
  const caps = [...document.querySelectorAll('[data-merge-caption]')].map((c) => c.textContent || '');
  return caps.length === 2 && caps.every((c) => /(?:\d+ pages?|\? pages)$/.test(c));
});
console.log('captions', await page.$$eval('[data-merge-caption]', (els) => els.map((e) => e.textContent)));
console.log('status', await page.locator('[data-status]').textContent());
console.log('error before', JSON.stringify(await page.locator('[data-error]').textContent()));
const btn = page.getByRole('button', { name: 'Merge PDFs', exact: true });
console.log('enabled', await btn.isEnabled());
await btn.click();
await page.waitForTimeout(4000);
console.log('status after', JSON.stringify(await page.locator('[data-status]').textContent()));
console.log('error after', JSON.stringify(await page.locator('[data-error]').textContent()));
console.log('downloads', await page.locator('[data-downloads] li').count());
await page.screenshot({ path: 'shots/debug-not-a-pdf.png', fullPage: true });
await browser.close();
