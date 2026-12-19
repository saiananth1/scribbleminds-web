import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome' });
for (const vp of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles({ name: 'budget.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/budget.xlsx') });
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => {
    const info = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { sel, missing: true };
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { sel, rect: [r.x, r.y, r.width, r.height].map(Math.round), display: s.display, visibility: s.visibility, opacity: s.opacity, hidden: el.hidden, text: (el.textContent || '').trim().slice(0, 40) };
    };
    return ['[data-drop-zone]', '[data-selection]', '[data-clear]', '[data-generic-workspace]', '[data-run]', '[data-controls]'].map(info);
  });
  console.log(vp.width, JSON.stringify(state, null, 1));
  await page.screenshot({ path: `.scratch/pdf-audit/excel-to-pdf/shots/state-after-select-${vp.width}.png`, fullPage: true });
  await page.close();
}
await browser.close();
