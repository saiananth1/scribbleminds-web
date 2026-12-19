import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto((process.env.BASE ?? 'http://127.0.0.1:4361') + '/app/csv-to-pdf/', { waitUntil: 'networkidle' });
const info = await page.evaluate(() => {
  return [...document.querySelectorAll('main h1, main h2')].map((el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { tag: el.tagName, text: el.innerText, rect: { w: r.width, h: r.height }, overflow: s.overflow, overflowX: s.overflowX, whiteSpace: s.whiteSpace, textOverflow: s.textOverflow, display: s.display, position: s.position, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, children: el.children.length };
  });
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
