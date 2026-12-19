import { chromium } from 'playwright';
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${BASE}/app/crop-pdf-pages/`);
const info = await page.evaluate(() => {
  const out = [];
  for (const sel of ['.site-header', 'header', '[aria-label="All tools"]', 'a[href="/"]', '[data-drop]', '.hero-controls', '[data-preview-status]']) {
    const el = document.querySelector(sel);
    if (!el) { out.push({ sel, missing: true }); continue; }
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const x = r.x + Math.min(r.width / 2, 20), y = r.y + Math.min(r.height / 2, 20);
    const hit = document.elementFromPoint(x, y);
    out.push({ sel, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, pos: cs.position, z: cs.zIndex, hit: hit ? `${hit.tagName}.${String(hit.className).slice(0, 40)}` : null });
  }
  const status = document.querySelector('[data-preview-status]');
  const chain = [];
  let n = status;
  while (n && n !== document.body) { const r = n.getBoundingClientRect(); chain.push(`${n.tagName}.${String(n.className).slice(0, 40)} w=${r.width.toFixed(1)} h=${r.height.toFixed(1)}`); n = n.parentElement; }
  return { out, statusChain: chain };
});
console.log(JSON.stringify(info, null, 2));
try {
  await page.getByRole('button', { name: 'All tools' }).click({ timeout: 5000 });
  console.log('All tools click: OK');
} catch (e) { console.log('All tools click FAILED:', String(e).split('\n').slice(0, 8).join('\n')); }
await page.setViewportSize({ width: 390, height: 844 });
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/twelve-pages.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(800);
console.log(await page.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-preview-page]')].find(b => b.getAttribute('aria-label') === 'Preview page 3');
  const r = btn.getBoundingClientRect();
  const parent = btn.parentElement;
  const pr = parent.getBoundingClientRect();
  const cs = getComputedStyle(parent);
  return { btn: { x: r.x, y: r.y, w: r.width, h: r.height }, row: { x: pr.x, w: pr.width }, rowOverflowX: cs.overflowX, scrollW: parent.scrollWidth, clientW: parent.clientWidth, listScrollW: document.querySelector('[data-list]').scrollWidth, listClientW: document.querySelector('[data-list]').clientWidth, listOverflowX: getComputedStyle(document.querySelector('[data-list]')).overflowX };
}));
// Preview status at desktop with file
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(500);
console.log(await page.evaluate(() => {
  const s = document.querySelector('[data-preview-status]');
  const r = s.getBoundingClientRect();
  const cs = getComputedStyle(s);
  const parent = s.parentElement.getBoundingClientRect();
  return { status: { x: r.x, y: r.y, w: r.width, h: r.height, text: s.textContent }, parent: { x: parent.x, y: parent.y, w: parent.width, h: parent.height }, overflow: cs.overflow, whiteSpace: cs.whiteSpace, display: cs.display };
}));
await browser.close();
