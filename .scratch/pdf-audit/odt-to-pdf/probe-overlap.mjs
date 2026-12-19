// Verify whether measured bounding-box overlaps are real click-blocking bugs.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const ODT_MIME = 'application/vnd.oasis.opendocument.text';

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

const pairs = [];
async function collectOverlaps() {
  return page.evaluate(() => {
    const visible = (el) => {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const els = [...document.querySelectorAll('a[href], button')].filter(visible).map((el) => ({ el, r: el.getBoundingClientRect() }));
    const out = [];
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i], b = els[j];
        const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (ox > 2 && oy > 2) {
          const cx = Math.max(a.r.left, b.r.left) + ox / 2;
          const cy = Math.max(a.r.top, b.r.top) + oy / 2;
          const at = document.elementFromPoint(cx, cy);
          const name = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
          out.push({
            a: `${a.el.tagName.toLowerCase()}[${name(a.el)}]`,
            b: `${b.el.tagName.toLowerCase()}[${name(b.el)}]`,
            overlap: `${Math.round(ox)}x${Math.round(oy)}`,
            atCenter: at ? `${at.tagName.toLowerCase()}${at.closest('a,button') ? '(' + name(at.closest('a,button')) + ')' : ''}` : null,
            aHasCenter: a.el.contains(at),
            bHasCenter: b.el.contains(at),
          });
        }
      }
    }
    return out;
  });
}

// ---------- landing at 1440 and 390 ----------
for (const [label, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
  await page.setViewportSize({ width, height });
  await page.goto(`${BASE}/pdf-tools/odt-to-pdf/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const overlaps = await collectOverlaps();
  console.log(`\n## landing ${label} overlaps (${overlaps.length})`);
  console.log(JSON.stringify(overlaps.slice(0, 12), null, 2));
}

// ---------- mobile results: can All tools be clicked? ----------
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/app/odt-to-pdf/`, { waitUntil: 'networkidle' });
const odt = await readFile(`${FIX}/notes.odt`);
await page.locator('input[type=file]').first().setInputFiles({ name: 'notes.odt', mimeType: ODT_MIME, buffer: odt });
await page.locator('[data-run]').click();
await page.getByRole('link', { name: 'Download PDF notes.pdf', exact: true }).waitFor({ timeout: 540_000 });
await page.waitForTimeout(400);
const allTools = page.getByRole('link', { name: 'All tools', exact: true });
const box = await allTools.boundingBox();
const geom = await page.evaluate(() => {
  const link = [...document.querySelectorAll('a[href]')].find((a) => (a.textContent || '').trim() === 'All tools');
  const r = link.getBoundingClientRect();
  const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return {
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    centerTop: center ? `${center.tagName.toLowerCase()}${center.closest('a,button') ? '(' + (center.closest('a,button').getAttribute('aria-label') || center.closest('a,button').textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + ')' : ''}` : null,
  };
});
console.log('\n## All tools link geometry with mobile results', JSON.stringify({ box, ...geom }, null, 2));
const nav = page.waitForURL(/\/pdf-tools\//, { timeout: 5000 }).then((u) => `navigated to ${u}`).catch(() => 'no navigation');
const fc = page.waitForEvent('filechooser', { timeout: 3000 }).then(() => 'filechooser opened').catch(() => 'no filechooser');
await allTools.click({ timeout: 5000 }).catch((e) => console.log('click error', String(e).slice(0, 150)));
console.log('\n## All tools click outcome', JSON.stringify({ nav: await nav, chooser: await fc }));

await context.close();
await browser.close();
