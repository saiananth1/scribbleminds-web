import { chromium } from '@playwright/test';
const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(BASE + '/pdf-tools/organize-pdf/');
const box = await page.evaluate(() => {
  const details = [...document.querySelectorAll('details')].find((d) => d.textContent.includes('Previous page, Next page, and the page number box'));
  details.open = true;
  details.scrollIntoView({ block: 'start' });
  const r = details.getBoundingClientRect();
  return { x: 0, y: Math.max(0, r.top), width: 1440, height: Math.min(400, r.height + 20) };
});
await page.waitForTimeout(300);
await page.screenshot({ path: OUT + '/shots-fresh/faq-preview-claim.png', clip: box });
console.log('saved clip', box);
await browser.close();
