// Layout audit for extract-pdf-pages at desktop and mobile widths.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const OUT = '.scratch/pdf-audit/extract-pdf-pages';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const SHOTS = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const findings = [];
const log = [];
const browser = await chromium.launch();

function report(name, data) {
  log.push({ name, ...data });
  console.log(name, JSON.stringify(data).slice(0, 600));
}

async function metrics(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - vw;
    // Widest offenders that stick out past the viewport.
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1) {
        offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), text: (el.textContent || '').trim().slice(0, 40), right: Math.round(r.right), width: Math.round(r.width) });
      }
    }
    // Clipped text: an element whose content overflows while overflow is not visible.
    const clipped = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || !el.getClientRects().length) continue;
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
        const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
        if (own) clipped.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), text: (el.textContent || '').trim().slice(0, 50), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      }
    }
    // Overlapping controls (buttons, inputs, selects, links) that are not ancestor/descendant.
    const controls = Array.from(document.querySelectorAll('button, input, select, a[href], [role=checkbox], [role=radio]'))
      .filter((el) => {
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length && !el.disabled;
      });
    const overlaps = [];
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i], b = controls[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 2 && h > 2) overlaps.push({ a: (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 40), b: (b.getAttribute('aria-label') || b.textContent || b.tagName).trim().slice(0, 40), area: Math.round(w * h) });
      }
    }
    return { vw, overflow, offenders: offenders.slice(0, 8), clipped: clipped.slice(0, 8), overlaps: overlaps.slice(0, 8) };
  });
}

async function reachability(page, names) {
  const result = {};
  for (const name of names) {
    const loc = page.getByRole('button', { name, exact: true }).first();
    if (!(await loc.count())) { result[name] = 'missing'; continue; }
    try {
      const box = await loc.boundingBox();
      if (!box) { result[name] = 'no-box'; continue; }
      const hit = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        const button = el?.closest('button');
        return button ? button.textContent.trim().slice(0, 40) : el ? el.tagName + '.' + String(el.className).slice(0, 30) : 'none';
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      result[name] = hit.includes(name) ? 'reachable' : `covered-by:${hit}`;
    } catch (error) {
      result[name] = `error:${String(error).slice(0, 80)}`;
    }
  }
  return result;
}

async function run(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  const tag = `${width}`;

  // Landing
  await page.goto(`${BASE}/pdf-tools/extract-pdf-pages/`);
  await page.waitForTimeout(1200);
  const landing = await metrics(page);
  await page.screenshot({ path: path.join(SHOTS, `landing-${tag}.png`), fullPage: true });
  report(`landing ${tag}`, landing);
  if (landing.overflow > 1) findings.push({ width, where: 'landing', kind: 'horizontal overflow', detail: landing });

  // App empty
  await page.goto(`${BASE}/app/extract-pdf-pages/`);
  await page.locator('[data-pdf-workspace="extract"]').waitFor();
  await page.waitForTimeout(600);
  const empty = await metrics(page);
  await page.screenshot({ path: path.join(SHOTS, `app-${tag}-empty.png`), fullPage: true });
  report(`app empty ${tag}`, empty);
  if (empty.overflow > 1) findings.push({ width, where: 'app-empty', kind: 'horizontal overflow', detail: empty });

  // Load twelve-pages
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
  await chooser.setFiles(path.resolve(`${CORPUS}/twelve-pages.pdf`));
  await page.locator('[data-status]').filter({ hasText: 'twelve-pages.pdf · 12 pages' }).waitFor({ timeout: 60000 });
  await page.getByRole('checkbox', { name: 'Select page 1', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Select page 4', exact: true }).check();
  await page.waitForTimeout(500);
  const loaded = await metrics(page);
  const reach = await reachability(page, ['Select all', 'Clear page selection', 'Upload again', 'Extract selected pages']);
  await page.screenshot({ path: path.join(SHOTS, `app-${tag}-loaded.png`), fullPage: true });
  report(`app loaded ${tag}`, { ...loaded, reach });
  if (loaded.overflow > 1) findings.push({ width, where: 'app-loaded', kind: 'horizontal overflow', detail: loaded });
  for (const [name, state] of Object.entries(reach)) if (state !== 'reachable') findings.push({ width, where: 'app-loaded', kind: `control ${name}: ${state}` });

  // Results: separate mode produces a multi-row list + zip button
  await page.getByRole('radio', { name: /Separate PDF/ }).check();
  await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
  await page.locator('[data-downloads] a').nth(1).waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  const results = await metrics(page);
  const reachResults = await reachability(page, ['Download all']);
  await page.screenshot({ path: path.join(SHOTS, `app-${tag}-results.png`), fullPage: true });
  report(`app results ${tag}`, { ...results, reachResults });
  if (results.overflow > 1) findings.push({ width, where: 'app-results', kind: 'horizontal overflow', detail: results });
  for (const [name, state] of Object.entries(reachResults)) if (state !== 'reachable') findings.push({ width, where: 'app-results', kind: `control ${name}: ${state}` });

  if (consoleErrors.length) findings.push({ width, where: 'console', kind: 'console errors', detail: consoleErrors });
  await context.close();
}

await run(1440, 1000);
await run(390, 844);
fs.writeFileSync(path.join(OUT, 'layout-report.json'), JSON.stringify({ findings, log }, null, 2));
console.log('FINDINGS:', JSON.stringify(findings, null, 2));
await browser.close();
