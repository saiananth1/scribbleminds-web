// Results-state hit test at 390x844: is any visible control occluded after conversion?
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${BASE}/app/word-to-pdf/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles({ name: 'meeting.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/meeting.docx') });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.locator('[data-run]').click();
await page.getByRole('link', { name: 'Download PDF meeting.pdf', exact: true }).waitFor({ timeout: 300000 });
await page.waitForTimeout(800);

const out = await page.evaluate(() => {
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const items = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role=button]')].filter(visible);
  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ox > 2 && oy > 2 && !a.contains(b) && !b.contains(a)) {
        const cx = Math.max(ra.left, rb.left) + ox / 2, cy = Math.max(ra.top, rb.top) + oy / 2;
        const top = document.elementFromPoint(cx, cy);
        pairs.push({
          a: `${a.tagName.toLowerCase()} "${label(a)}" [${[ra.x, ra.y, ra.width, ra.height].map(Math.round)}]`,
          b: `${b.tagName.toLowerCase()} "${label(b)}" [${[rb.x, rb.y, rb.width, rb.height].map(Math.round)}]`,
          overlap: [Math.round(ox), Math.round(oy)],
          elementAtOverlap: top ? `${top.tagName.toLowerCase()} "${label(top.closest('a,button') || top)}"` : null,
          aReceives: a.contains(top) || a === top,
          bReceives: b.contains(top) || b === top,
        });
      }
    }
  }
  return { scroll: [scrollX, scrollY], bodyClass: document.body.className, pairs };
});
console.log(JSON.stringify(out, null, 2));
await page.screenshot({ path: `${ROOT}shots/app-mobile-results-viewport.png` });
await browser.close();
