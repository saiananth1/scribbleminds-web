import { chromium } from 'playwright';

const browser = await chromium.launch();
for (const [width, height] of [[390, 844], [1440, 1000]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4361/app/pdf-reverse/', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
  await page.waitForTimeout(1800);
  const info = await page.evaluate(() => {
    const anchors = [...document.querySelectorAll('a[href="/app/"]')].map((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { html: el.outerHTML.slice(0, 400), parent: el.parentElement?.outerHTML.slice(0, 500), rect: [r.left, r.top, r.width, r.height], display: s.display, visibility: s.visibility, opacity: s.opacity, pointerEvents: s.pointerEvents, position: s.position, zIndex: s.zIndex, overflow: s.overflow };
    });
    const upload = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').includes('Upload again'));
    const ur = upload?.getBoundingClientRect();
    const hit = ur ? document.elementFromPoint(ur.left + ur.width / 2, ur.top + ur.height / 2) : null;
    return { anchors, uploadRect: ur ? [ur.left, ur.top, ur.width, ur.height] : null, hit: hit ? `${hit.tagName}.${hit.className} aria=${hit.getAttribute('aria-label')}` : null };
  });
  console.log(width, JSON.stringify(info, null, 2));
  await ctx.close();
}
await browser.close();
