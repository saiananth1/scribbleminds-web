import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file][data-picker]').setInputFiles(`${FIX}/rgb.jpg`);
await page.waitForTimeout(600);
const info = await page.evaluate(() => {
  const measure = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { sel, hidden: el.hidden, display: cs.display, overflow: cs.overflow, w: r.width, h: r.height, x: r.x, y: r.y };
  };
  return [
    measure('.pdf-workspace'), measure('.hero-controls'), measure('.pdf-drop'), measure('.pdf-actions'),
    measure('[data-choose]'), measure('[data-clear]'), measure('.hero-drop-icon'), measure('.drag-hint'),
  ];
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
