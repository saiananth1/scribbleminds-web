import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(BASE + '/pdf-tools/excel-to-pdf/', { waitUntil: 'networkidle' });
const info = await page.evaluate(() => {
  const link = document.querySelector('.mega-tool-link');
  const chain = [];
  let n = link;
  while (n && n !== document.documentElement) {
    const s = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    chain.push({
      tag: n.tagName.toLowerCase(), cls: String(n.className).slice(0, 80),
      rect: [r.x, r.y, r.width, r.height].map(Math.round),
      display: s.display, visibility: s.visibility, opacity: s.opacity,
      overflow: s.overflow, position: s.position, transform: s.transform, clipPath: s.clipPath,
      maxHeight: s.maxHeight, pointerEvents: s.pointerEvents, contentVisibility: s.contentVisibility,
      ariaHidden: n.getAttribute('aria-hidden'), inert: n.inert,
    });
    n = n.parentElement;
  }
  return { chain, text: link.textContent, html: link.outerHTML.slice(0, 300) };
});
console.log(JSON.stringify(info, null, 2));
await page.evaluate(() => window.scrollTo(0, 1650));
await page.waitForTimeout(300);
await page.screenshot({ path: '.scratch/pdf-audit/excel-to-pdf/shots/landing-overlap-region.png' });
await browser.close();
