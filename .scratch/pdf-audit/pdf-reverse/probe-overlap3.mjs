import { chromium } from 'playwright';

const browser = await chromium.launch();
for (const [width, height] of [[390, 844], [1440, 1000]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4361/app/pdf-reverse/', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
  await page.waitForTimeout(1800);
  const info = await page.evaluate(() => {
    const upload = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').includes('Upload again'));
    const ur = upload?.getBoundingClientRect();
    const hit = ur ? document.elementFromPoint(ur.left + ur.width / 2, ur.top + ur.height / 2) : null;
    const chain = [];
    let el = hit;
    while (el && chain.length < 8) { chain.push(`${el.tagName}${el.className && typeof el.className === 'string' ? '.' + el.className : ''}${el.getAttribute?.('aria-label') ? `[aria=${el.getAttribute('aria-label')}]` : ''}`); el = el.parentElement; }
    const nav = document.querySelector('nav[aria-label="Workspace navigation"]');
    const nr = nav?.getBoundingClientRect();
    const navStyle = nav ? (({ display, visibility, opacity, zIndex, position, pointerEvents }) => ({ display, visibility, opacity, zIndex, position, pointerEvents }))(getComputedStyle(nav)) : null;
    const overlapEls = [];
    if (ur) for (const a of document.querySelectorAll('a, button')) {
      const r = a.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const x = Math.min(r.right, ur.right) - Math.max(r.left, ur.left);
      const y = Math.min(r.bottom, ur.bottom) - Math.max(r.top, ur.top);
      if (x > 4 && y > 4) {
        const hitAtCenter = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        overlapEls.push({ el: `${a.tagName} ${(a.innerText || a.getAttribute('aria-label') || a.getAttribute('href') || '').trim().slice(0, 40)}`, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], topmostAtItsCenter: hitAtCenter ? `${hitAtCenter.tagName}${hitAtCenter.closest('a,button') ? ' in ' + hitAtCenter.closest('a,button').tagName + ' ' + (hitAtCenter.closest('a,button').innerText || hitAtCenter.closest('a,button').getAttribute('aria-label') || '') : ''}` : null });
      }
    }
    return { uploadRect: ur ? [Math.round(ur.left), Math.round(ur.top), Math.round(ur.width), Math.round(ur.height)] : null, hitChain: chain, navRect: nr ? [Math.round(nr.left), Math.round(nr.top), Math.round(nr.width), Math.round(nr.height)] : null, navStyle, overlapEls };
  });
  console.log(width, JSON.stringify(info, null, 1));
  await ctx.close();
}
await browser.close();
