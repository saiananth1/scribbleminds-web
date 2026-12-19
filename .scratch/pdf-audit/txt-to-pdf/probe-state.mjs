import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
await page.goto('http://127.0.0.1:4361/app/txt-to-pdf/', { waitUntil: 'load' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
await (await chooser).setFiles({ name: 'one.txt', mimeType: 'text/plain', buffer: Buffer.from('one\ntwo\n') });
await page.waitForTimeout(800);
for (const selector of ['[data-controls]', '[data-selection]', '[data-clear]', '[data-generic-workspace]', '[data-upload-again]', '[data-run]', '[data-results]']) {
  const loc = page.locator(selector).first();
  const count = await loc.count();
  console.log(selector, { count, visible: count ? await loc.isVisible() : null, hidden: count ? await loc.isHidden() : null });
}
console.log('body classes:', await page.evaluate(() => document.body.className));
await browser.close();
