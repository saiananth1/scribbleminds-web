import { chromium } from 'playwright';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-reverse/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(1800);
const info = await page.evaluate(() => {
  const els = [...document.querySelectorAll('a')].filter((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  });
  const upload = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent || '').includes('Upload again'));
  const ur = upload?.getBoundingClientRect();
  return els.map((el) => {
    const r = el.getBoundingClientRect();
    const overlap = ur && Math.min(r.right, ur.right) - Math.max(r.left, ur.left) > 4 && Math.min(r.bottom, ur.bottom) - Math.max(r.top, ur.top) > 4;
    return { text: (el.innerText || '').trim().slice(0, 40), href: el.getAttribute('href'), cls: el.className, aria: el.getAttribute('aria-label'), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], overlapWithUpload: overlap, html: el.outerHTML.slice(0, 220) };
  });
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
