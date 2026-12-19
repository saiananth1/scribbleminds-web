import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-run]') && !document.querySelector('[data-run]').disabled);
await page.locator('[data-run]').click();
await page.waitForFunction(() => document.querySelector('[data-results]')?.hidden === false, null, { timeout: 120000 });
const info = await page.evaluate(() => {
  const list = document.querySelector('[data-result-list]');
  const rows = [...list.querySelectorAll(':scope > li')];
  const style = getComputedStyle(list);
  return {
    rows: rows.length,
    listClientHeight: list.clientHeight,
    listScrollHeight: list.scrollHeight,
    overflowY: style.overflowY,
    rowRects: rows.map((r) => {
      const b = r.getBoundingClientRect();
      const link = r.querySelector('a[download], a');
      const lb = link?.getBoundingClientRect();
      return { top: Math.round(b.top), height: Math.round(b.height), linkVisible: lb ? lb.width > 0 && lb.height > 0 : null };
    }),
  };
});
console.log(JSON.stringify(info, null, 2));
// Scroll the list to the last row and check the last link is clickable/visible
const last = page.locator('[data-result-list] a[download]').last();
await last.scrollIntoViewIfNeeded();
console.log('last link visible after scroll:', await last.isVisible(), await last.getAttribute('download'));
// Start over clears everything
await page.getByRole('button', { name: 'Start over' }).click();
console.log('after start over: results hidden =', await page.locator('[data-results]').isHidden(), 'selection hidden =', await page.locator('[data-selection]').isHidden());
// choose again and test Clear selection
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
await page.getByRole('button', { name: 'Clear selection' }).click();
console.log('after clear: selection hidden =', await page.locator('[data-selection]').isHidden(), 'run visible =', await page.locator('[data-run]').isVisible());
await browser.close();
