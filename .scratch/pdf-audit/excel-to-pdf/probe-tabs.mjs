// Focused probe: why are the Budget/Notes preview tabs unclickable?
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
await page.locator('input[type=file]').setInputFiles({ name: 'budget.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/budget.xlsx') });
await page.waitForSelector('[data-generic-workspace]:not([hidden])');
await page.waitForTimeout(500);
const info = await page.evaluate(() => {
  return [...document.querySelectorAll('.preview-tab')].map((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return {
      text: el.textContent.trim(), rect: [r.x, r.y, r.width, r.height].map(Math.round),
      display: s.display, visibility: s.visibility, pointerEvents: s.pointerEvents, disabled: el.disabled,
      topAtCenter: top ? `${top.tagName.toLowerCase()}.${String(top.className).slice(0, 60)}` : null,
      topIsSelfOrChild: top ? el.contains(top) : false,
      html: el.outerHTML.slice(0, 250),
    };
  });
});
console.log(JSON.stringify(info, null, 2));
try {
  await page.getByRole('button', { name: 'Notes', exact: true }).click({ trial: true, timeout: 8000 });
  console.log('trial click OK');
} catch (e) {
  console.log('trial click FAILED:', String(e).slice(0, 1200));
}
await browser.close();
