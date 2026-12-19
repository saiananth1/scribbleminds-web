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
    if (ix > 4 && iy > 4 && a.tagName === 'A') {
      const chain = [];
      for (let p = a; p && p !== document.body; p = p.parentElement) { const r = p.getBoundingClientRect(); chain.push({ tag: p.tagName, cls: typeof p.className === 'string' ? p.className : '', rect: [r.left, r.top, r.right, r.bottom].map(Math.round), pos: getComputedStyle(p).position }); }
      out.push({ a: a.outerHTML.slice(0, 200), chain, b: b.outerHTML.slice(0, 120) });
    }
  }
  return out;
});
console.log(JSON.stringify(detail, null, 2));
await browser.close();
