import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForSelector('[data-picker]', { state: 'attached' });
await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.waitForTimeout(800);
const overlay = page.locator('[data-overlay]');
await overlay.scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
console.log('window scrollY', await page.evaluate(() => scrollY));
await page.fill('[data-text]', 'Layout check');
for (const [kind, fx, fy] of [['text', 0.2, 0.2], ['text', 0.5, 0.5], ['cover', 0.55, 0.1], ['rect', 0.2, 0.6], ['line', 0.4, 0.8]]) {
  await page.locator(`input[data-kind][value="${kind}"]`).check({ force: true });
  const ob = await overlay.boundingBox();
  const x = ob.x + ob.width * fx, y = ob.y + ob.height * fy;
  const hit = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return { tag: el?.tagName, cls: el?.className?.toString?.().slice(0, 50) }; }, [x, y]);
  console.log(`${kind}: overlay`, JSON.stringify({ x: Math.round(ob.x), y: Math.round(ob.y), w: Math.round(ob.width), h: Math.round(ob.height) }), 'click', Math.round(x), Math.round(y), 'hit', JSON.stringify(hit), 'scrollY', await page.evaluate(() => scrollY));
  await page.mouse.click(x, y);
  await page.waitForTimeout(250);
  console.log('  activeElement:', await page.evaluate(() => { const a = document.activeElement; const r = a?.getBoundingClientRect?.(); return { tag: a?.tagName, cls: a?.className?.toString?.().slice(0, 40), y: r ? Math.round(r.y) : null }; }), 'scrollY', await page.evaluate(() => scrollY));
  console.log('  list:', await page.locator('[data-objects] li span').allTextContents(), 'pos:', await page.locator('[data-edit-position]').textContent());
}
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf/mobile-place-debug.png', fullPage: false });
await browser.close();
