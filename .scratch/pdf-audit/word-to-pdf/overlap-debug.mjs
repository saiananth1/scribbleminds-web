// Diagnose overlap findings: are the overlapping controls in sticky/fixed layers?
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });

async function analyze(url, viewport, label) {
  const page = await browser.newPage({ viewport });
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  const result = await page.evaluate(() => {
    const visible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const items = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role=button]')]
      .filter(visible)
      .map((el) => ({ el, r: el.getBoundingClientRect() }));
    const layer = (el) => {
      const chain = [];
      for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
        const s = getComputedStyle(node);
        if (s.position !== 'static') chain.push(`${node.tagName.toLowerCase()}.${String(node.className).split(' ')[0]}:${s.position}${node === el && s.zIndex !== 'auto' ? ' z=' + s.zIndex : ''}`);
      }
      return chain;
    };
    const overlaps = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (ox > 2 && oy > 2) {
          overlaps.push({
            a: `${a.el.tagName.toLowerCase()} "${name(a.el)}" [${Math.round(a.r.x)},${Math.round(a.r.y)} ${Math.round(a.r.width)}x${Math.round(a.r.height)}] layers=${layer(a.el).slice(0, 2).join('>')}`,
            b: `${b.el.tagName.toLowerCase()} "${name(b.el)}" [${Math.round(b.r.x)},${Math.round(b.r.y)} ${Math.round(b.r.width)}x${Math.round(b.r.height)}] layers=${layer(b.el).slice(0, 2).join('>')}`,
            ox: Math.round(ox), oy: Math.round(oy),
            contains: a.el.contains(b.el) || b.el.contains(a.el),
          });
        }
      }
    }
    return { scroll: { x: scrollX, y: scrollY }, overlaps: overlaps.slice(0, 60), total: overlaps.length };
  });
  const stickyOnly = result.overlaps.filter((o) => !o.contains && !/sticky|fixed/.test(o.a.layers + o.b.layers));
  console.log(`\n=== ${label} ${url} @${viewport.width} scroll=${JSON.stringify(result.scroll)} total=${result.total} nonStickyNonContained=${stickyOnly.length}`);
  for (const o of stickyOnly.slice(0, 25)) console.log(JSON.stringify(o));
  await page.close();
}

await analyze('/pdf-tools/word-to-pdf/', { width: 1440, height: 1000 }, 'landing desktop');
await analyze('/pdf-tools/word-to-pdf/', { width: 390, height: 844 }, 'landing mobile');
await analyze('/app/word-to-pdf/', { width: 390, height: 844 }, 'app mobile');
await browser.close();
