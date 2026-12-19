// Geometry dump of the mobile sticky header/toolbar overlap.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${BASE}/app/word-to-pdf/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles({ name: 'meeting.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/meeting.docx') });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(500);

async function dump(label) {
  const data = await page.evaluate(() => {
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { rect: [r.x, r.y, r.width, r.height].map(Math.round), pos: s.position, top: s.top, z: s.zIndex, cls: String(el.className).slice(0, 80) }; };
    const clear = document.querySelector('[data-clear]');
    const toolbar = document.querySelector('.preview-toolbar');
    const header = document.querySelector('.site-header');
    const upload = document.querySelector('[data-upload-again]');
    const reset = document.querySelector('[data-app-reset]');
    const clearR = clear.getBoundingClientRect();
    const at = (x, y) => { const el = document.elementFromPoint(x, y); return el ? `${el.tagName.toLowerCase()} "${(el.closest('a,button')?.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}"` : null; };
    return {
      scroll: [scrollX, scrollY],
      header: rect(header), toolbar: rect(toolbar), clear: rect(clear), upload: rect(upload), reset: rect(reset),
      clearParent: clear.parentElement?.className,
      clearCenterHit: at(clearR.x + clearR.width / 2, clearR.y + clearR.height / 2),
      clearLeftHit: at(clearR.x + 10, clearR.y + clearR.height / 2),
      toolbarParent: toolbar?.parentElement?.className,
    };
  });
  console.log(`\n=== ${label}`, JSON.stringify(data, null, 2));
  await page.screenshot({ path: `${ROOT}shots/overlap-${label}.png` });
}

await page.evaluate(() => window.scrollTo(0, 477));
await page.waitForTimeout(400);
await dump('selected-scrolled');

await page.locator('[data-run]').click();
await page.getByRole('link', { name: 'Download PDF meeting.pdf', exact: true }).waitFor({ timeout: 300000 });
await page.waitForTimeout(800);
await dump('results');
await browser.close();
