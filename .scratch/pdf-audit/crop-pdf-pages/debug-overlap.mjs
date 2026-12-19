import { chromium } from 'playwright';
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/pdf-tools/crop-pdf-pages/`, { waitUntil: 'networkidle' });
console.log(JSON.stringify(await page.evaluate(() => {
  const all = [...document.querySelectorAll('a[href]')].map(el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 50), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), display: cs.display, parent: el.parentElement?.tagName + '.' + String(el.parentElement?.className).slice(0, 30) };
  }).filter(e => e.w > 1 && e.h > 1);
  const pairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x));
    const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
    const inter = ix * iy;
    const smaller = Math.min(a.w * a.h, b.w * b.h);
    if (inter / smaller > 0.45) pairs.push({ a, b, ratio: +(inter / smaller).toFixed(2) });
  }
  return pairs;
}), null, 2));
await browser.close();
