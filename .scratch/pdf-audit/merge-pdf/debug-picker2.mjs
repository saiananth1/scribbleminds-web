import { chromium } from 'playwright';
import { BASE, fixture } from './lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (m) => console.log('console', m.type(), m.text()));
await page.goto(BASE + '/pdf-tools/merge-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);

async function tryUpload(names) {
  const btn = page.getByRole('button', { name: 'Choose PDFs', exact: true }).first();
  console.log('button visible/enabled', await btn.isVisible(), await btn.isEnabled(), 'count', await page.getByRole('button', { name: 'Choose PDFs', exact: true }).count());
  try {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), btn.click()]);
    await chooser.setFiles(names.map(fixture));
    console.log('uploaded', names.length, names[0]);
  } catch (e) {
    console.log('FAILED to open chooser for', names.join(','), e.message.split('\n')[0]);
  }
}
await tryUpload(['one-page.pdf']);
console.log('caption:', await page.locator('[data-merge-caption]').first().textContent());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
await tryUpload(['zero-byte.pdf']);
await tryUpload(['unicode.txt']);
await tryUpload(Array(12).fill('one-page.pdf'));
console.log('rows:', await page.locator('ol[data-list] > li:not(.pdf-add-card-item)').count());
await browser.close();
