import { chromium } from 'playwright';
import path from 'node:path';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'multi-field.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.waitForTimeout(800);

const info = await page.evaluate(() => {
  const actions = document.querySelector('.fill-actions');
  const b = actions.getBoundingClientRect();
  const chain = [];
  let el = actions;
  while (el) {
    const s = getComputedStyle(el);
    chain.push({ tag: el.tagName, cls: String(el.className).slice(0, 50), overflow: s.overflow, overflowY: s.overflowY, position: s.position, height: Math.round(el.getBoundingClientRect().height) });
    el = el.parentElement;
  }
  const s = getComputedStyle(actions);
  return {
    actionsBox: { top: b.top, bottom: b.bottom, height: b.height },
    actionsStyle: { position: s.position, bottom: s.bottom, insetBlockEnd: s.insetBlockEnd, padding: s.padding, margin: s.margin },
    chain,
  };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
