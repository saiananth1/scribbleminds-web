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

async function boxes(tag) {
  const out = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) };
    };
    return {
      viewportHeight: window.innerHeight,
      scrollY: Math.round(window.scrollY),
      save: r('[data-save]'),
      fields: r('[data-fields]'),
      firstControl: r('[data-fields] .fill-control'),
      result: r('[data-result]'),
      panel: r('.converter-panel'),
    };
  });
  console.log(tag, JSON.stringify(out));
}

await boxes('initial (top of page)');
await page.screenshot({ path: path.join(scratch, 'shots', 'mobile-viewport-initial.png') });
await page.evaluate(() => window.scrollTo(0, 500));
await page.waitForTimeout(300);
await boxes('scrolled 500');
await page.screenshot({ path: path.join(scratch, 'shots', 'mobile-viewport-scrolled500.png') });
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(300);
await boxes('scrolled to bottom');
await page.screenshot({ path: path.join(scratch, 'shots', 'mobile-viewport-bottom.png') });
await browser.close();
