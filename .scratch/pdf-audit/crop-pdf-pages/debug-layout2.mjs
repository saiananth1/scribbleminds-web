import { chromium } from 'playwright';
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/pdf-tools/crop-pdf-pages/`, { waitUntil: 'networkidle' });
const data = await page.evaluate(() => {
  const findLink = (text) => [...document.querySelectorAll('a')].find(a => a.textContent.trim().startsWith(text));
  const describe = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60), rect: { x: r.x, y: r.y, w: r.width, h: r.height }, pos: cs.position, z: cs.zIndex, opacity: cs.opacity, visibility: cs.visibility, display: cs.display, parent: el.parentElement?.tagName + '.' + String(el.parentElement?.className).slice(0, 50), grand: el.parentElement?.parentElement?.tagName + '.' + String(el.parentElement?.parentElement?.className).slice(0, 50) };
  };
  const a = findLink('PDF Converter');
  const b = findLink('Rotate PDF Pages');
  return { a: describe(a), b: describe(b) };
});
console.log(JSON.stringify(data, null, 2));
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
console.log(JSON.stringify(await page.evaluate(() => {
  const links = [...document.querySelectorAll('a, button')].filter(el => (el.getAttribute('aria-label') || el.textContent).trim().includes('All tools') || (el.getAttribute('aria-label') || el.textContent).trim() === 'Scribbleminds');
  return links.map(el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const hit = document.elementFromPoint(r.x + Math.min(r.width / 2, 20), r.y + Math.min(r.height / 2, 20));
    return { tag: el.tagName, label: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40), rect: { x: r.x, y: r.y, w: r.width, h: r.height }, hit: hit?.tagName + '.' + String(hit?.className).slice(0, 40), chain: [...(function* () { let n = el; while (n && n !== document.body) { yield `${n.tagName}.${String(n.className).slice(0, 30)}[pos=${getComputedStyle(n).position},z=${getComputedStyle(n).zIndex},op=${getComputedStyle(n).opacity},tf=${getComputedStyle(n).transform.slice(0, 30)}]`; n = n.parentElement; } })()] };
  });
}), null, 2));
await browser.close();
