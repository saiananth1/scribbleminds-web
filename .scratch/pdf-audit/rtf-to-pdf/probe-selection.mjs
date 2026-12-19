import fs from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4361/pdf-tools/rtf-to-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  const b = document.querySelector('[data-choose]');
  return b && !b.disabled;
});
console.log('before choose, visible buttons:', JSON.stringify(await page.locator('button:visible').allInnerTexts()));
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  page.getByRole('button', { name: 'Choose RTF', exact: true }).click(),
]);
await chooser.setFiles({ name: 'memo.rtf', mimeType: 'text/rtf', buffer: fs.readFileSync('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/memo.rtf') });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(1500);
console.log('after choose, visible buttons:', JSON.stringify(await page.locator('button:visible').allInnerTexts()));
console.log('after choose, visible links:', JSON.stringify(await page.locator('a:visible').allInnerTexts()));
console.log('selection visible:', await page.locator('[data-selection]').isVisible());
console.log('hero controls visible:', await page.locator('[data-controls]').isVisible());
console.log('workspace text:', (await page.locator('[data-generic-workspace]').innerText()).slice(0, 800));
console.log('status:', await page.locator('[data-status]').innerText());
console.log('run visible:', await page.locator('[data-generic-workspace] [data-run]').isVisible(), 'disabled:', await page.locator('[data-generic-workspace] [data-run]').isDisabled());
await browser.close();
