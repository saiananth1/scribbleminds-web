import { chromium } from '@playwright/test';
const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(BASE + '/pdf-tools/organize-pdf/');
const info = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('details')) {
    const r = el.getBoundingClientRect();
    out.push({ summary: el.querySelector('summary')?.textContent?.trim().slice(0, 60), open: el.open, rect: { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }, display: getComputedStyle(el).display, vis: getComputedStyle(el).visibility });
  }
  return out;
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: OUT + '/shots-fresh/landing-full.png', fullPage: true });
await browser.close();
