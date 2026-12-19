// Focused check: are the mobile header/content "overlaps" real at scroll 0,
// or just a sticky header layered over content (normal)? Also records stacking.
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const ODS_MIME = 'application/vnd.oasis.opendocument.spreadsheet';
const ROOT = new URL('./', import.meta.url).pathname;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

async function snapshot(label) {
  const data = await page.evaluate(() => {
    const all = (sel) => [...document.querySelectorAll(sel)];
    const describe = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 50), text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), position: s.position, zIndex: s.zIndex };
    };
    const header = document.querySelector('header');
    const headerInner = document.querySelector('.header-inner');
    const reset = document.querySelector('[data-app-reset]');
    const upload = document.querySelector('[data-upload-again]');
    const zoomOut = document.querySelector('[data-zoom-out]');
    const allTools = all('a').find((a) => a.textContent.trim() === 'All tools');
    const hit = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const x = Math.max(0, Math.min(window.innerWidth - 1, r.left + r.width / 2));
      const y = Math.max(0, Math.min(window.innerHeight - 1, r.top + r.height / 2));
      const top = document.elementFromPoint(x, y);
      return { point: [Math.round(x), Math.round(y)], top: top ? `${top.tagName.toLowerCase()}.${String(top.className).slice(0, 40)}` : null, self: top === el || el?.contains(top) };
    };
    return {
      scrollY: window.scrollY,
      header: header ? describe(header) : null,
      headerInner: headerInner ? describe(headerInner) : null,
      bodyClass: document.body.className,
      reset: reset ? describe(reset) : null,
      upload: upload ? describe(upload) : null,
      zoomOut: zoomOut ? describe(zoomOut) : null,
      allTools: allTools ? describe(allTools) : null,
      hitAllTools: hit(allTools),
      hitUpload: hit(upload),
      hitReset: hit(reset),
      hitZoomOut: hit(zoomOut),
    };
  });
  console.log(`\n## ${label}\n${JSON.stringify(data, null, 2)}`);
  await page.screenshot({ path: `${ROOT}shots/${label}.png` });
  return data;
}

try {
  await page.goto(`${BASE}/app/ods-to-pdf/`, { waitUntil: 'networkidle' });
  await snapshot('mobile-scroll0-initial');
  await page.locator('input[type=file]').first().setInputFiles(`${FIX}/ledger.ods`);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await snapshot('mobile-scroll0-selected');
  // Scroll so the workspace controls sit under the header.
  const uploadBox = await page.locator('[data-upload-again]').boundingBox();
  await page.evaluate((y) => window.scrollTo(0, Math.max(0, y - 40)), Math.round(uploadBox.y));
  await page.waitForTimeout(300);
  await snapshot('mobile-scrolled-upload-under-header');
  // Convert, then inspect result controls under the header.
  await page.locator('[data-run]').click();
  await page.getByRole('link', { name: /^Download PDF/ }).waitFor({ state: 'visible', timeout: 120_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await snapshot('mobile-scroll0-results');
} finally {
  await context.close();
  await browser.close();
}
