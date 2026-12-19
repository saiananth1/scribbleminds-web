import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
const picker = page.locator('input[type=file][data-picker]');
await picker.setInputFiles(`${FIX}/rgb.jpg`);
await page.waitForTimeout(600);
const info = await page.evaluate(() => {
  const el = document.querySelector('[data-clear]');
  const cs = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return { hidden: el.hidden, display: cs.display, visibility: cs.visibility, rect: { w: rect.width, h: rect.height }, parentDisplay: getComputedStyle(el.parentElement).display, html: el.outerHTML };
});
console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/images-to-pdf/clear-debug.png', fullPage: true });
await browser.close();
