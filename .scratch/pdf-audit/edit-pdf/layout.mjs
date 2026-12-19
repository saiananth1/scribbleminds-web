import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf';

const browser = await chromium.launch();
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`);
}

async function audit(viewport, tag) {
  const page = await browser.newPage({ viewport });
  const logs = [];
  page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`CONSOLE: ${m.text()}`); });
  page.on('requestfailed', (r) => logs.push(`REQFAIL: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${BASE}/app/edit-pdf/`);
  await page.waitForSelector('[data-picker]', { state: 'attached' });
  // landing-style layout before upload
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${tag} no horizontal overflow before upload`, overflow <= 1, `overflow=${overflow}px`);
  await page.screenshot({ path: `${OUT}/layout-${tag}-before.png`, fullPage: true });

  await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
  await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 20000 });
  await page.waitForTimeout(700);
  // exercise the panel: place a text, a cover, a rect, an image and a line
  const overlay = page.locator('[data-overlay]');
  await overlay.scrollIntoViewIfNeeded();
  const ob = await overlay.boundingBox();
  await page.fill('[data-text]', 'Layout check');
  await page.mouse.click(ob.x + ob.width * 0.2, ob.y + ob.height * 0.2);
  await page.locator('input[data-kind][value="cover"]').check({ force: true });
  await page.mouse.click(ob.x + ob.width * 0.55, ob.y + ob.height * 0.1);
  await page.locator('input[data-kind][value="rect"]').check({ force: true });
  await page.mouse.click(ob.x + ob.width * 0.2, ob.y + ob.height * 0.6);
  await page.locator('input[data-kind][value="image"]').check({ force: true });
  await page.setInputFiles('[data-image-picker]', `${OUT}/logo.png`);
  await page.waitForTimeout(300);
  await page.mouse.click(ob.x + ob.width * 0.6, ob.y + ob.height * 0.5);
  await page.locator('input[data-kind][value="line"]').check({ force: true });
  await page.mouse.click(ob.x + ob.width * 0.4, ob.y + ob.height * 0.8);
  await page.waitForTimeout(400);

  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${tag} no horizontal overflow with workspace open`, overflow <= 1, `overflow=${overflow}px`);

  // unreachable controls: every visible interactive control in the workspace must be the hit target at its centre after scrolling
  const controls = await page.locator('[data-workspace] button, [data-workspace] a[href], [data-workspace] input, [data-workspace] select, [data-workspace] [role="button"], [data-workspace] [tabindex="0"]').all();
  const unreachable = [];
  let checked = 0;
  for (const control of controls) {
    if (!(await control.isVisible())) continue;
    const cbox = await control.boundingBox();
    // skip container-level regions: their centre is not a meaningful hit target
    if (!cbox || (cbox.width > viewport.width * 0.9 && cbox.height > viewport.height * 1.2)) continue;
    checked++;
    await control.scrollIntoViewIfNeeded().catch(() => {});
    const info = await control.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      const style = getComputedStyle(el);
      const transparent = Number(style.opacity) === 0;
      const target = transparent ? el.closest('label') : el;
      const reachable = !target || !hit ? true : (hit === target || target.contains(hit) || hit.contains(target));
      return { tag: el.tagName, text: (el.textContent ?? '').trim().slice(0, 30), label: el.getAttribute('aria-label'), cx: Math.round(cx), cy: Math.round(cy), hit: hit ? `${hit.tagName}.${String(hit.className).slice(0, 30)}` : null, reachable, w: Math.round(r.width), h: Math.round(r.height) };
    });
    if (!info.reachable) unreachable.push(info);
  }
  check(`${tag} all ${checked} interactive controls reachable`, unreachable.length === 0, unreachable.length ? JSON.stringify(unreachable.slice(0, 6)) : '');

  // overlapping controls (exclude nesting and zero-opacity inputs)
  const overlaps = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-workspace] button, [data-workspace] a[href], [data-workspace] select, [data-workspace] input[type="text"], [data-workspace] input[type="number"]')]
      .filter((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0 && r.width > 2 && r.height > 2; });
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], b = els[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 4 && h > 4 && w * h > 0.2 * Math.min(ra.width * ra.height, rb.width * rb.height)) {
        out.push({ a: (a.textContent || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 25), b: (b.textContent || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 25), overlap: Math.round(w * h) });
      }
    }
    return out;
  });
  check(`${tag} no overlapping controls`, overlaps.length === 0, overlaps.length ? JSON.stringify(overlaps.slice(0, 8)) : '');

  // clipped text
  const clipped = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('[data-workspace] h2, [data-workspace] h3, [data-workspace] legend, [data-workspace] button, [data-workspace] label, [data-workspace] p, [data-workspace] a')) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      if (el.textContent.trim().length === 0) continue;
      if (el.scrollWidth - el.clientWidth > 4 && ['hidden', 'clip'].includes(s.overflowX) && s.textOverflow !== 'ellipsis') {
        out.push({ tag: el.tagName, text: el.textContent.trim().slice(0, 40), scroll: el.scrollWidth, client: el.clientWidth });
      } else if (el.scrollHeight - el.clientHeight > 4 && ['hidden', 'clip'].includes(s.overflowY)) {
        out.push({ tag: el.tagName, text: el.textContent.trim().slice(0, 40), scrollH: el.scrollHeight, clientH: el.clientHeight });
      }
    }
    return out;
  });
  check(`${tag} no clipped text`, clipped.length === 0, clipped.length ? JSON.stringify(clipped.slice(0, 8)) : '');

  // toolbar + sheet fit inside viewport width
  const wide = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('[data-workspace] *')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (s.display === 'none' || r.width === 0) continue;
      if (r.right > document.documentElement.clientWidth + 2 || r.left < -2) out.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    }
    return out;
  });
  check(`${tag} nothing extends past the viewport width`, wide.length === 0, wide.length ? JSON.stringify(wide.slice(0, 6)) : '');

  await page.screenshot({ path: `${OUT}/layout-${tag}-after.png`, fullPage: true });
  fs.writeFileSync(`${OUT}/layout-${tag}-logs.txt`, logs.join('\n'));
  check(`${tag} no console/page errors`, logs.length === 0, logs.slice(0, 4).join(' | '));
  await page.close();
}

await audit({ width: 1440, height: 1000 }, 'desktop');
await audit({ width: 390, height: 844 }, 'mobile');
fs.writeFileSync(`${OUT}/layout-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
await browser.close();
