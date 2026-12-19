import { chromium } from 'playwright';
import { BASE, fixture } from './lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (m) => console.log('console', m.type(), m.text()));
await page.goto(BASE + '/pdf-tools/merge-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDFs', exact: true }).click()]);
await chooser.setFiles([fixture('simple-3p.pdy'.replace('pdy', 'pdf')), fixture('not-a-pdf.pdf')]);
for (let i = 0; i < 8; i++) {
  await page.waitForTimeout(1000);
  console.log(i + 1, 's', JSON.stringify(await page.locator('[data-status]').textContent()), JSON.stringify(await page.$$eval('[data-merge-caption]', (els) => els.map((e) => e.textContent))));
}
await browser.close();
