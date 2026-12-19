import { chromium } from 'playwright';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-reverse/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(1800);
const info = await page.evaluate(() => {
  const details = document.querySelector('details.app-nav');
  const nav = details?.querySelector('nav');
  const summary = details?.querySelector('summary');
  const sr = summary?.getBoundingClientRect();
  const nr = nav?.getBoundingClientRect();
  const ds = details ? getComputedStyle(details) : null;
  const ns = nav ? getComputedStyle(nav) : null;
  // What is painted at several points around the nav?
  const pts = [[358, 60], [358, 70], [358, 90], [358, 125], [358, 135], [358, 160], [320, 90], [370, 90]];
  const at = pts.map(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const interactive = el?.closest('a,button,summary');
    return { x, y, hit: el ? `${el.tagName}${typeof el.className === 'string' && el.className ? '.' + el.className : ''}` : null, interactive: interactive ? `${interactive.tagName} ${(interactive.innerText || interactive.getAttribute('aria-label') || '').trim().slice(0, 30)}` : null };
  });
  return {
    open: details?.open,
    detailsRect: details ? details.getBoundingClientRect().toJSON() : null,
    summaryRect: sr ? [sr.left, sr.top, sr.width, sr.height] : null,
    navRect: nr ? [nr.left, nr.top, nr.width, nr.height] : null,
    detailsStyle: ds ? { position: ds.position, display: ds.display, overflow: ds.overflow, zIndex: ds.zIndex } : null,
    navStyle: ns ? { position: ns.position, display: ns.display, visibility: ns.visibility, opacity: ns.opacity, transform: ns.transform, zIndex: ns.zIndex, pointerEvents: ns.pointerEvents } : null,
    at,
  };
});
console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-reverse/shots/probe-mobile-header.png', clip: { x: 280, y: 0, width: 110, height: 220 } });
await browser.close();
