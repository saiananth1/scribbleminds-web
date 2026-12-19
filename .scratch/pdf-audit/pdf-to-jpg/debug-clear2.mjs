import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
const info = await page.evaluate(() => {
  const sel = document.querySelector('[data-selection]');
  const btn = sel.querySelector('[data-clear]');
  const b = btn?.getBoundingClientRect();
  const cs = btn ? getComputedStyle(btn) : null;
  return {
    selectionHidden: sel.hidden,
    selectionHTML: sel.outerHTML.slice(0, 500),
    btnRect: b ? { w: b.width, h: b.height, top: b.top, left: b.left } : null,
    display: cs?.display, visibility: cs?.visibility,
  };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
