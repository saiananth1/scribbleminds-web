import { chromium } from 'playwright';
import { BASE, fixture } from './lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(BASE + '/pdf-tools/merge-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDFs', exact: true }).click()]);
await chooser.setFiles([fixture('simple-3p.pdf'), fixture('one-page.pdf')]);
await page.waitForFunction(() => document.querySelectorAll('ol[data-list] > li:not(.pdf-add-card-item)').length === 2);
const reset = page.locator('[data-app-reset]');
console.log('reset visible', await reset.isVisible(), 'box', await reset.boundingBox());
await reset.click();
console.log('rows after', await page.locator('ol[data-list] > li:not(.pdf-add-card-item)').count());
console.log('status after', JSON.stringify(await page.locator('[data-status]').textContent()));
await browser.close();
