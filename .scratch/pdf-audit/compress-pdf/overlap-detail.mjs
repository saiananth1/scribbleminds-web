import { launch, open, selectFile, settle } from './harness.mjs';
const browser = await launch();
const { page } = await open(browser, { viewport: { width: 390, height: 844 } });
await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
await settle(page);
await page.waitForTimeout(600);
const detail = await page.evaluate(() => {
  const visible = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  const interactive = [...document.querySelectorAll('body *')].filter(visible).filter((el) => el.matches('button, a[href], input, select, textarea, summary, [role="menuitem"], [role="radio"], label') && !el.closest('[hidden]'));
  const out = [];
  for (let i = 0; i < interactive.length; i++) for (let j = i + 1; j < interactive.length; j++) {
    const a = interactive[i], b = interactive[j];
    if (a.contains(b) || b.contains(a)) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
    const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ix > 4 && iy > 4) out.push({ a: a.outerHTML.slice(0, 160), b: b.outerHTML.slice(0, 160), ra: [ra.left, ra.top, ra.right, ra.bottom].map(Math.round), rb: [rb.left, rb.top, rb.right, rb.bottom].map(Math.round), ix: Math.round(ix), iy: Math.round(iy) });
  }
  return out;
});
console.log(JSON.stringify(detail, null, 2));
await browser.close();
