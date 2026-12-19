// Hit-test the reported overlaps to see whether any control is actually occluded.
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${BASE}/app/word-to-pdf/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles({ name: 'meeting.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: (await import('node:fs')).readFileSync('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/meeting.docx') });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(600);

const hit = await page.evaluate(() => {
  const info = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const chain = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.position !== 'static' || cs.zIndex !== 'auto' || cs.pointerEvents === 'none' || cs.visibility === 'hidden') chain.push(`${n.tagName.toLowerCase()}.${String(n.className).split(' ')[0]} pos=${cs.position} z=${cs.zIndex} pe=${cs.pointerEvents} vis=${cs.visibility} op=${cs.opacity}`);
    }
    return { text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), rect: [r.x, r.y, r.width, r.height].map(Math.round), chain: chain.slice(0, 5) };
  };
  const byText = (needle) => [...document.querySelectorAll('a, button, summary')].find((el) => ((el.getAttribute('aria-label') || el.textContent || '').trim().startsWith(needle)) && el.getBoundingClientRect().width > 0);
  const allTools = byText('All tools');
  const upload = byText('Upload again');
  const out = { allTools: allTools && info(allTools), uploadAgain: upload && info(upload) };
  if (allTools && upload) {
    const a = allTools.getBoundingClientRect(), b = upload.getBoundingClientRect();
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    const cx = Math.max(a.left, b.left) + ox / 2, cy = Math.max(a.top, b.top) + oy / 2;
    const top = document.elementFromPoint(cx, cy);
    out.overlap = { ox: Math.round(ox), oy: Math.round(oy), cx: Math.round(cx), cy: Math.round(cy) };
    out.elementAtOverlap = top && info(top.closest('a,button') || top);
    out.allToolsIsAncestorOfTop = allTools.contains(top);
    out.uploadIsAncestorOfTop = upload.contains(top);
  }
  return out;
});
console.log(JSON.stringify(hit, null, 2));
await page.screenshot({ path: `${ROOT}shots/app-mobile-selected-viewport.png` });

// Landing: is the mega panel actually rendered or hidden?
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(`${BASE}/pdf-tools/word-to-pdf/`, { waitUntil: 'networkidle' });
const panel = await page.evaluate(() => {
  const link = [...document.querySelectorAll('a')].find((a) => a.textContent.trim() === 'Convert PDF to JPG');
  if (!link) return 'link not found';
  const chain = [];
  for (let n = link; n && n !== document.documentElement; n = n.parentElement) {
    const s = getComputedStyle(n);
    chain.push({
      node: `${n.tagName.toLowerCase()}.${String(n.className).split(' ').slice(0, 2).join('.')}`,
      display: s.display, visibility: s.visibility, opacity: s.opacity, position: s.position,
      height: n.getBoundingClientRect().height, overflow: s.overflow, clipPath: s.clipPath,
      pointerEvents: s.pointerEvents, ariaHidden: n.getAttribute('aria-hidden'), inert: n.inert || undefined,
    });
  }
  return chain.filter((c) => c.display !== 'inline' || c.position !== 'static').slice(0, 12);
});
console.log('LANDING MEGA PANEL CHAIN');
console.log(JSON.stringify(panel, null, 2));
await browser.close();
