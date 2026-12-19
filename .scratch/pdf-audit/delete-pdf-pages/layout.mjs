// Layout audit for delete-pdf-pages (app + landing) at desktop 1440x1000 and mobile 390x844.
// Checks horizontal overflow, clipped text, covered/unreachable controls, and saves screenshots.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/delete-pdf-pages');
const SHOTS = path.join(OUT, 'shots');
await mkdir(SHOTS, { recursive: true });

const findings = [];
const browser = await chromium.launch();

function analyse() {
  const vw = window.innerWidth;
  const doc = document.documentElement;
  const overflowX = Math.max(doc.scrollWidth, document.body.scrollWidth) - vw;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0;
  };
  const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 70);
  const scope = document.querySelector('[data-pdf-workspace]') ?? document.querySelector('main') ?? document.body;
  const interactive = [...scope.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=menuitem]')].filter(visible);
  const covered = [];
  const offscreen = [];
  for (const el of interactive) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) offscreen.push({ tag: el.tagName, label: label(el), left: Math.round(r.left), right: Math.round(r.right) });
    const x = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
    const y = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2));
    if (r.top > window.innerHeight || r.bottom < 0) continue; // vertically offscreen is normal scrolling
    const hit = document.elementFromPoint(x, y);
    if (!hit) continue;
    if (hit.closest('astro-dev-toolbar')) continue; // dev-only overlay, absent in production
    if (hit === el || el.contains(hit) || hit.contains(el)) continue;
    covered.push({ tag: el.tagName, label: label(el), hitTag: hit.tagName, hitLabel: label(hit) });
  }
  const clipped = [];
  for (const el of document.querySelectorAll('h1,h2,h3,p,span,label,button,a,li,dd,dt,legend,strong')) {
    if (!visible(el)) continue;
    const text = (el.textContent || '').trim();
    if (!text) continue;
    if (el.children.length && !el.matches('button,a,label,li,dd,dt,span,p,h1,h2,h3')) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowY === 'auto' || cs.overflowY === 'scroll') continue;
    const clipX = el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== 'visible';
    const clipY = el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible';
    if (clipX || clipY) clipped.push({ tag: el.tagName, text: text.slice(0, 60), clipX, clipY, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
  }
  return { vw, vh: window.innerHeight, overflowX, covered, offscreen, clipped };
}

async function check(page, name, shot) {
  const result = await page.evaluate(analyse);
  const bad = result.overflowX > 1 || result.covered.length || result.offscreen.length || result.clipped.length;
  if (result.overflowX > 1) findings.push({ name, kind: 'horizontal-overflow', px: result.overflowX });
  for (const item of result.covered) findings.push({ name, kind: 'covered-control', ...item });
  for (const item of result.offscreen) findings.push({ name, kind: 'offscreen-control', ...item });
  for (const item of result.clipped) findings.push({ name, kind: 'clipped-text', ...item });
  if (shot) await page.screenshot({ path: path.join(SHOTS, shot), fullPage: false });
  console.log(`${bad ? 'ISSUES' : 'ok    '} ${name} ${bad ? JSON.stringify({ overflowX: result.overflowX, covered: result.covered.length, offscreen: result.offscreen.length, clipped: result.clipped.length }) : ''}`);
  return result;
}

for (const [tag, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

  // Landing page
  await page.goto(`${BASE}/pdf-tools/delete-pdf-pages/`, { waitUntil: 'networkidle' });
  await check(page, `${tag}:landing`, `${tag}-landing.png`);
  const landingWorkspace = await page.locator('[data-pdf-workspace]').isVisible().catch(() => false);
  console.log(`${tag}: landing workspace visible = ${landingWorkspace}`);
  if (landingWorkspace) {
    await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
    await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 30000 });
    await page.waitForTimeout(800);
    await check(page, `${tag}:landing-loaded`, `${tag}-landing-loaded.png`);
    await page.locator('input[aria-label="Select page 2"]').check();
    await page.locator('[data-run]').click();
    await page.waitForFunction(() => {
      const results = document.querySelector('[data-results]');
      return results && !results.hidden;
    }, null, { timeout: 60000 });
    await page.waitForTimeout(400);
    await check(page, `${tag}:landing-results`, `${tag}-landing-results.png`);
  }

  // App empty
  await page.goto(`${BASE}/app/delete-pdf-pages/`, { waitUntil: 'networkidle' });
  await check(page, `${tag}:app-empty`, `${tag}-app-empty.png`);

  // App loaded
  await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, 'twelve-pages.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(600);
  await check(page, `${tag}:app-loaded`, `${tag}-app-loaded.png`);

  // Preview drawer
  await page.getByRole('button', { name: 'Preview page 12', exact: true }).click();
  await page.waitForTimeout(800);
  await check(page, `${tag}:preview-open`, `${tag}-preview.png`);
  await page.getByRole('button', { name: 'Close preview' }).click();

  // Results
  await page.locator('input[aria-label="Select page 2"]').check();
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => {
    const results = document.querySelector('[data-results]');
    return results && !results.hidden;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  await check(page, `${tag}:results`, `${tag}-results.png`);

  // A long document list (60 pages)
  await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, 'sixty-pages.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length === 60, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await check(page, `${tag}:sixty-pages`, `${tag}-sixty.png`);

  if (logs.length) findings.push({ name: `${tag}:console`, kind: 'console', logs });
  await page.close();
}

await browser.close();
console.log('\nFINDINGS', JSON.stringify(findings, null, 1));
