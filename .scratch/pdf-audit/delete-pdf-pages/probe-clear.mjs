// Why does [data-clear] not accept clicks after loading a PDF?
import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4361/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await page.waitForTimeout(300);
const info = await page.evaluate(() => {
  const el = document.querySelector('[data-clear]');
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const chain = [];
  for (let n = el; n; n = n.parentElement) {
    const s = getComputedStyle(n);
    chain.push({ tag: n.tagName, cls: n.className?.toString?.().slice(0, 60), display: s.display, visibility: s.visibility, height: n.getBoundingClientRect().height, overflow: s.overflow });
  }
  return { hidden: el.hidden, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, display: cs.display, chain };
});
console.log(JSON.stringify(info, null, 1));
try {
  await page.locator('[data-clear]').click({ timeout: 3000 });
  console.log('CLICK OK');
} catch (e) {
  console.log('CLICK ERROR:', e.message.split('\n').slice(0, 12).join('\n'));
}
await browser.close();
