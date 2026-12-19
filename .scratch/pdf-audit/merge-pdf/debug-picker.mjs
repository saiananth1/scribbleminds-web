import { chromium } from 'playwright';
import { BASE, fixture } from './lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (m) => console.log('console', m.type(), m.text()));
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(BASE + '/pdf-tools/merge-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);

async function tryUpload(names) {
  const btn = page.getByRole('button', { name: 'Choose PDFs', exact: true }).first();
  console.log('button visible/enabled', await btn.isVisible(), await btn.isEnabled());
  try {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), btn.click()]);
    await chooser.setFiles(names.map(fixture));
    console.log('uploaded', names.join(','));
  } catch (e) {
    console.log('FAILED to open chooser for', names.join(','), e.message.split('\n')[0]);
  }
}
await tryUpload(['zero-byte.pdf']);
console.log('error:', await page.locator('[data-error]').textContent());
await tryUpload(['unicode.txt']);
console.log('error:', await page.locator('[data-error]').textContent());
await tryUpload(Array(12).fill('one-page.pdf'));
console.log('rows:', await page.locator('ol[data-list] > li:not(.pdf-add-card-item)').count());
await browser.close();
