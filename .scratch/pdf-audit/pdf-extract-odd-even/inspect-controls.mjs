import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
for (const viewport of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-upload-again], .preview-toolbar, [data-preview-meta], .wb-mobile-bar, [class*=mobile], [class*=sticky]')];
    return els.map((e) => {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return {
        tag: e.tagName.toLowerCase(), cls: e.className?.toString().slice(0, 80),
        text: (e.textContent || '').trim().slice(0, 40),
        display: cs.display, position: cs.position, visibility: cs.visibility,
        rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        inViewport: r.bottom > 0 && r.top < window.innerHeight,
      };
    });
  });
  console.log(`--- ${viewport.label} ---`);
  for (const i of info) console.log(JSON.stringify(i));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-extract-odd-even/controls-${viewport.label}.png`, fullPage: false });
  await page.close();
}
await browser.close();
