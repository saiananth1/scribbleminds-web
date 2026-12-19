import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4321/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
const btn = page.getByRole('button', { name: 'Reset tool' });
console.log('visible', await btn.isVisible(), 'enabled', await btn.isEnabled());
const box = await btn.boundingBox();
console.log('box', box);
// initial click
try { await btn.click({ timeout: 3000 }); console.log('initial reset click OK'); } catch (e) { console.log('initial FAIL', e.message.split('\n').slice(0,6).join(' | ')); }
// after load and result
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await page.locator('input[aria-label="Select page 3"]').check();
await page.locator('[data-run]').click();
await page.waitForFunction(() => { const r = document.querySelector('[data-results]'); return r && !r.hidden; }, null, { timeout: 60000 });
await page.waitForTimeout(300);
console.log('after result: visible', await btn.isVisible(), 'enabled', await btn.isEnabled(), 'box', await btn.boundingBox());
const hit = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Reset tool');
  const r = b.getBoundingClientRect();
  const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, hit: h?.outerHTML.slice(0, 120) };
});
console.log('hit', JSON.stringify(hit));
try { await btn.click({ timeout: 3000 }); console.log('post-result reset click OK'); } catch (e) { console.log('post-result FAIL', e.message.split('\n').slice(0,8).join(' | ')); }
await browser.close();
