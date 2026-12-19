import { chromium } from 'playwright';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);

const controls = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, input, select, textarea, a, [role=button], [role=tab]')) {
    const visible = el.offsetParent !== null || (el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    if (!visible) continue;
    out.push({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type'),
      name: el.getAttribute('name'),
      id: el.id,
      text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.value || '').trim().slice(0, 60),
      accept: el.getAttribute('accept'),
    });
  }
  return out;
});
console.log(JSON.stringify(controls, null, 1));
console.log('TITLE:', await page.title());
await page.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/initial-desktop.png', fullPage: true });
await browser.close();
