import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(BASE + '/pdf-tools/excel-to-pdf/', { waitUntil: 'networkidle' });
const pairs = await page.evaluate(() => {
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const els = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, [tabindex]:not([tabindex="-1"])')].filter(visible);
  const out = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j];
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
    const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ox > 2 && oy > 2) {
      const chain = (el) => { const p=[]; let n=el; while(n && n!==document.body){p.push(`${n.tagName.toLowerCase()}${n.className?'.'+String(n.className).split(' ').join('.'):''}`); n=n.parentElement;} return p.slice(0,5).join(' < '); };
      out.push({ a: chain(a), b: chain(b), ra: [ra.x,ra.y,ra.width,ra.height].map(Math.round), rb: [rb.x,rb.y,rb.width,rb.height].map(Math.round) });
    }
  }
  return out;
});
console.log(JSON.stringify(pairs, null, 2));
await browser.close();
