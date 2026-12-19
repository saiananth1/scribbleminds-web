// Layout audit at 1440x1000 and 390x844 for the app and landing routes.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const report = [];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

const measure = () => page.evaluate(() => {
  const doc = document.documentElement;
  const visible = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 1 || r.height <= 1) return false;
    // Skip elements inside closed drawers (opacity 0) and screen-reader-only clones.
    let n = el;
    while (n && n !== document.documentElement) {
      const s = getComputedStyle(n);
      if (s.opacity === '0' || s.visibility === 'hidden' || s.display === 'none') return false;
      if (s.clipPath && s.clipPath.includes('inset(50%)')) return false;
      n = n.parentElement;
    }
    return true;
  };
  const interactive = [...document.querySelectorAll('button, input, select, a[href], textarea')]
    .filter(visible)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60),
        tag: el.tagName.toLowerCase(),
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) },
      };
    });
  const offscreen = interactive.filter(i => i.rect.right > window.innerWidth + 1 || i.rect.x < -1);
  // Text clipping: elements that render text directly and overflow their own box.
  const clipped = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!hasText) continue;
    const clippedX = el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== 'visible';
    const clippedY = el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible';
    if (clippedX || clippedY) clipped.push({ text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60), tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), scrollW: el.scrollWidth, clientW: el.clientWidth, scrollH: el.scrollHeight, clientH: el.clientHeight });
  }
  // Pairwise overlap between interactive controls (ignore containment).
  const overlaps = [];
  for (let i = 0; i < interactive.length; i++) {
    for (let j = i + 1; j < interactive.length; j++) {
      const a = interactive[i].rect, b = interactive[j].rect;
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
      const inter = ix * iy;
      if (!inter) continue;
      const smaller = Math.min(a.w * a.h, b.w * b.h);
      if (inter / smaller > 0.45) overlaps.push({ a: interactive[i].label, b: interactive[j].label, ratio: +(inter / smaller).toFixed(2) });
    }
  }
  // Is each visible control the topmost element at its center?
  const covered = [];
  for (const el of document.querySelectorAll('button, input, select, a[href]')) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    const x = r.x + Math.min(r.width / 2, 20);
    const y = r.y + Math.min(r.height / 2, 20);
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue; // offscreen: scrollable, skip hit test
    const hit = document.elementFromPoint(x, y);
    if (hit && !el.contains(hit) && !hit.contains(el)) {
      covered.push({ label: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60), by: (hit.getAttribute('aria-label') || hit.textContent || hit.tagName).trim().replace(/\s+/g, ' ').slice(0, 60) });
    }
  }
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    scrollWidth: doc.scrollWidth,
    horizontalOverflow: doc.scrollWidth > window.innerWidth + 1,
    interactiveCount: interactive.length,
    offscreen,
    clipped,
    overlaps,
    covered,
  };
});

async function checkPage(route, viewport, withFile) {
  await page.setViewportSize(viewport);
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});
  if (withFile) {
    await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
    await page.waitForSelector('[data-list] > li');
    await page.waitForTimeout(800);
    for (const [side, value] of Object.entries({ top: 10, right: 5, bottom: 15, left: 20 })) {
      await page.locator(`[data-margin="${side}"]`).fill(String(value));
    }
    await page.waitForTimeout(400);
  }
  const data = await measure();
  const tag = `${route.replace(/[\/]/g, '_') || 'root'}-${viewport.width}x${viewport.height}${withFile ? '-file' : ''}`;
  await page.screenshot({ path: `${OUT}layout-${tag}.png`, fullPage: false });
  report.push({ route, viewportSize: viewport.width + 'x' + viewport.height, withFile, ...data });
}

for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  for (const withFile of [false, true]) await checkPage('/app/crop-pdf-pages/', viewport, withFile);
  await checkPage('/pdf-tools/crop-pdf-pages/', viewport, false);
  await checkPage('/pdf-tools/crop-pdf-pages/', viewport, true);
}

await browser.close();
await writeFile(`${OUT}04-layout.json`, JSON.stringify({ report, errors }, null, 2));
for (const r of report) {
  console.log(`\n== ${r.route} ${r.viewportSize} file=${r.withFile} overflow=${r.horizontalOverflow} scrollW=${r.scrollWidth} controls=${r.interactiveCount}`);
  if (r.offscreen.length) console.log('  OFFSCREEN:', JSON.stringify(r.offscreen));
  if (r.clipped.length) console.log('  CLIPPED:', JSON.stringify(r.clipped));
  if (r.overlaps.length) console.log('  OVERLAPS:', JSON.stringify(r.overlaps));
  if (r.covered.length) console.log('  COVERED:', JSON.stringify(r.covered));
}
console.log('ERRORS:', errors);
