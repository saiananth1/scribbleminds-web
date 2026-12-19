import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
const chain = await page.evaluate(() => {
  const out = [];
  let el = document.querySelector('[data-selection] [data-clear]');
  while (el && el !== document.documentElement) {
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''} display=${cs.display} rect=${Math.round(b.width)}x${Math.round(b.height)}`);
    el = el.parentElement;
  }
  return out;
});
console.log(chain.join('\n'));
await browser.close();
