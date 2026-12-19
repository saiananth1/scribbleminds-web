import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-color-space';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
await page.goto(`${BASE}/app/pdf-color-space/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', '.scratch/pdf-edge-corpus/files/images.pdf');
await page.waitForTimeout(500);
const controls = await page.evaluate(() => {
  const out = [];
  document.querySelectorAll('button, input, select, textarea, a, [role=button]').forEach((el) => {
    const r = el.getBoundingClientRect();
    out.push({ tag: el.tagName, id: el.id, cls: (el.className?.toString?.() || '').slice(0, 80), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), type: el.getAttribute('type'), href: el.getAttribute('href'), visible: r.width > 0 && r.height > 0 });
  });
  return out;
});
console.log(JSON.stringify(controls, null, 1));
// exercise preview controls
for (const sel of ['[data-zoom-in]', '[data-zoom-out]', '[data-zoom-fit]', '[data-pdf-zoom-in]', '[data-pdf-zoom-out]']) {
  const l = page.locator(sel).first();
  if (await l.count() && await l.isVisible()) { await l.click(); await page.waitForTimeout(200); console.log('clicked', sel); }
}
// click visible buttons with short aria labels in preview toolbar
const btns = await page.locator('.pdf-preview-toolbar button, [data-pdf-preview] button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent.trim()));
console.log('PREVIEW BUTTONS', JSON.stringify(btns));
console.log('LOGS', JSON.stringify(logs));
await page.screenshot({ path: `${OUT}/controls-desktop.png`, fullPage: true });
await browser.close();
