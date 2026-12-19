import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4363';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForSelector('[data-picker]', { state: 'attached' });
await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.waitForTimeout(500);

const box = await page.locator('[data-overlay]').boundingBox();
console.log('overlay box', box);
for (const [fx, fy] of [[0.25, 0.2], [0.7, 0.3], [0.7, 0.38], [0.5, 0.5]]) {
  const x = box.x + box.width * fx, y = box.y + box.height * fy;
  const info = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    return { tag: el?.tagName, cls: el?.className?.toString?.().slice(0, 80), parent: el?.parentElement?.className?.toString?.().slice(0, 60) };
  }, [x, y]);
  console.log(`point ${fx},${fy} at ${x.toFixed(0)},${y.toFixed(0)} ->`, info);
  await page.mouse.click(x, y);
  await page.waitForTimeout(150);
  console.log('  object count:', await page.locator('.edit-object').count());
}
// now with text typed first
await page.fill('[data-text]', 'Size check');
await page.fill('[data-text-size]', '100');
const x = box.x + box.width * 0.7, y = box.y + box.height * 0.3;
console.log('after typing, point 0.7,0.3 ->', await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  return { tag: el?.tagName, cls: el?.className?.toString?.().slice(0, 80) };
}, [x, y]));
await page.mouse.click(x, y);
await page.waitForTimeout(200);
console.log('object count after typed place:', await page.locator('.edit-object').count());
console.log('last data-size:', await page.locator('.edit-object').last().getAttribute('data-size'));
console.log('pos:', await page.locator('[data-edit-position]').textContent());
await browser.close();
