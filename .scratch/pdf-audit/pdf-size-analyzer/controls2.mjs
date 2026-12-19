import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const events = [];
page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page.on('pageerror', (e) => events.push('pageerror: ' + e.message));
await page.goto('http://127.0.0.1:4361/app/pdf-size-analyzer/', { waitUntil: 'networkidle' });
await page.locator('input[type=file][data-wb-file]').setInputFiles('.scratch/pdf-edge-corpus/files/images.pdf');
await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table'), null, { timeout: 20000 });
await page.waitForTimeout(500);
const html = await page.evaluate(() => document.querySelector('[data-zoom-in]')?.closest('.preview-toolbar')?.outerHTML ?? 'not found');
console.log(html.slice(0, 1500));
const label = await page.evaluate(() => {
  const btn = document.querySelector('[data-zoom-in]');
  const toolbar = btn?.closest('.preview-toolbar');
  return toolbar?.querySelector('.preview-zoom-label')?.textContent;
});
console.log('label:', label);
for (const [sel, name] of [['[data-zoom-in]', 'zoom in'], ['[data-zoom-in]', 'zoom in again'], ['[data-zoom-out]', 'zoom out'], ['[data-zoom-fit]', 'fit']]) {
  const before = await page.evaluate(() => document.querySelector('.preview-zoom-label')?.textContent);
  await page.locator(sel).first().click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => document.querySelector('.preview-zoom-label')?.textContent);
  console.log(`${name}: ${before} -> ${after}`);
}
// app reset button (icon button) - click it and see the state go back to empty
await page.locator('[data-app-reset]').first().click();
await page.waitForTimeout(500);
const state = await page.evaluate(() => ({
  stage: document.querySelector('form[data-workbench-tool]')?.getAttribute('data-wb-stage'),
  table: document.querySelectorAll('[data-wb-output] .wb-table').length,
  fileLabel: document.querySelector('[data-wb-file-label]')?.textContent?.trim(),
}));
console.log('after app reset:', state);
console.log('events:', events.length ? events : 'none');
await browser.close();
