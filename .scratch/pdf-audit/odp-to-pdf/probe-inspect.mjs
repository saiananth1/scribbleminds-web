import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(`${BASE}/app/odp-to-pdf/`, { waitUntil: 'networkidle' });
console.log(await page.evaluate(() => [...document.querySelectorAll('input[type=file]')].map((el) => ({ accept: el.accept, multiple: el.multiple, hidden: el.hidden, outer: el.outerHTML.slice(0, 300) }))));
// choose file then enumerate visibility of controls
await page.locator('input[type=file]').first().setInputFiles({ name: 'slides.odp', mimeType: 'application/vnd.oasis.opendocument.presentation', buffer: Buffer.from(await (await import('node:fs/promises')).readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/slides.odp')) });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
const vis = await page.evaluate(() => {
  const names = ['[data-drop-zone]', '[data-choose]', '[data-clear]', '[data-selection]', '[data-upload-again]', '[data-app-reset]', '[data-run]', '[data-status]', '[data-error-summary]'];
  const out = {};
  for (const n of names) {
    const el = document.querySelector(n);
    if (!el) { out[n] = 'MISSING'; continue; }
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    out[n] = { visible: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70) };
  }
  return out;
});
console.log(JSON.stringify(vis, null, 2));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/odp-to-pdf/shots/inspect-selected.png', fullPage: true });
await browser.close();
