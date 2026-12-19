import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-color-space';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(`${BASE}/app/pdf-color-space/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', '.scratch/pdf-edge-corpus/files/images.pdf');
await page.waitForTimeout(500);
const visible = await page.evaluate(() => [...document.querySelectorAll('button, input, select, textarea, a, [role=button]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((el) => ({ tag: el.tagName, cls: (el.className?.toString?.() || '').slice(0, 60), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), aria: el.getAttribute('aria-label'), title: el.getAttribute('title'), type: el.getAttribute('type') })));
console.log(JSON.stringify(visible, null, 1));
// click the toolbar icon at top right of preview if any
const toolbarButtons = page.locator('.pdf-preview-toolbar button, .preview-toolbar button, [data-pdf-toolbar] button');
console.log('toolbar count', await toolbarButtons.count());
for (let i = 0; i < await toolbarButtons.count(); i++) {
  const b = toolbarButtons.nth(i);
  if (await b.isVisible()) {
    const label = await b.getAttribute('aria-label') ?? (await b.textContent());
    await b.click(); await page.waitForTimeout(400);
    console.log('clicked toolbar:', JSON.stringify(label), 'logs:', JSON.stringify(logs));
    await page.keyboard.press('Escape').catch(() => {});
  }
}
await page.screenshot({ path: `${OUT}/controls2-desktop.png`, fullPage: true });
console.log('LOGS', JSON.stringify(logs));
await browser.close();
