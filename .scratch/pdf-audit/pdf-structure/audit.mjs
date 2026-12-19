import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const SHOT_DIR = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-structure';
const results = [];

const consoleIssues = [];
const pageErrors = [];
const failedRequests = [];

function attach(page, bucket) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') bucket.console.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => bucket.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    if (!failure) return;
    if (/net::ERR_ABORTED/.test(failure.errorText)) return;
    bucket.failedRequests.push(`${req.url()} :: ${failure.errorText}`);
  });
}

function newBucket() { return { console: [], pageErrors: [], failedRequests: [] }; }

async function shot(page, name) {
  const file = path.join(SHOT_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

async function overflowInfo(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        const style = getComputedStyle(el);
        if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') continue;
        // ignore elements inside a scrollable ancestor
        let p = el.parentElement, clipped = false;
        while (p && p !== document.body) {
          const ps = getComputedStyle(p);
          if (/(auto|scroll|hidden)/.test(ps.overflowX)) { clipped = true; break; }
          p = p.parentElement;
        }
        if (clipped) continue;
        offenders.push({ tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 80), right: Math.round(r.right), left: Math.round(r.left), width: Math.round(r.width) });
        if (offenders.length >= 8) break;
      }
    }
    return { innerWidth: vw, scrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, offenders };
  });
}

async function waitForOutcome(page) {
  await page.waitForFunction(() => {
    const table = document.querySelector('.wb-table');
    const err = document.querySelector('[data-wb-error]');
    const status = document.querySelector('[data-wb-status]');
    const errVisible = err && !err.hidden && err.textContent.trim();
    return Boolean(table || errVisible) || (status && /Done|Check input|No result/.test(status.textContent));
  }, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(350);
}

async function readOutcome(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('.wb-table tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()));
    const err = document.querySelector('[data-wb-error]');
    const status = document.querySelector('[data-wb-status]');
    return {
      rows,
      error: err && !err.hidden ? err.textContent.trim() : '',
      status: status ? status.textContent.trim() : '',
      meta: (() => { const m = document.querySelector('[data-wb-meta]'); return m && !m.hidden ? m.textContent.trim() : ''; })(),
    };
  });
}

async function runFixture(browser, route, name, opts = {}) {
  const viewport = opts.viewport ?? { width: 1440, height: 1000 };
  const bucket = newBucket();
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  attach(page, bucket);
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  const fileInput = page.locator('input[type=file]').first();
  await fileInput.setInputFiles(path.join(CORPUS, name));
  await waitForOutcome(page);
  const outcome = await readOutcome(page);
  const overflow = await overflowInfo(page);
  let screenshot = null;
  if (overflow.scrollWidth > overflow.innerWidth + 1) screenshot = await shot(page, `overflow-${opts.tag ?? name}-${viewport.width}`);
  await ctx.close();
  const entry = { route, fixture: name, viewport, ...outcome, overflow, ...bucket };
  results.push(entry);
  return entry;
}

const EXPECT_PAGES = {
  'acroform.pdf': 1, 'attachment.pdf': 1, 'blank-mixed.pdf': 4, 'images.pdf': 2, 'mixed-sizes.pdf': 5,
  'one-page.pdf': 1, 'protected.pdf': 1, 'rotated.pdf': 4, 'scanned.pdf': 1, 'simple-3p.pdf': 3,
  'sixty-pages.pdf': 60, 'tables.pdf': 2, 'twelve-pages.pdf': 12,
};

const browser = await chromium.launch();

// ---- Phase A: every corpus PDF it accepts, desktop, app route ----
const invalid = new Set(['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf']);
const corpus = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.pdf')).sort();
const desktop = {};
for (const name of corpus) {
  desktop[name] = await runFixture(browser, '/app/pdf-structure/', name);
}

// ---- Phase B: invalid inputs also on landing route ----
const landing = {};
for (const name of ['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf']) {
  landing[name] = await runFixture(browser, '/pdf-tools/pdf-structure/', name, { tag: `landing-${name}` });
}

// ---- Phase C: mobile viewport ----
const mobile = {};
for (const name of ['simple-3p.pdf', 'protected.pdf', 'sixty-pages.pdf', 'attachment.pdf']) {
  mobile[name] = await runFixture(browser, '/app/pdf-structure/', name, { viewport: { width: 390, height: 844 }, tag: `mobile-${name}` });
}

// ---- Phase D: controls on desktop app route ----
const ctl = newBucket();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
attach(page, ctl);
await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
const controls = {};
controls.hasFileInput = await page.locator('input[type=file]').count();
controls.hasRun = await page.locator('[data-wb-run]').count();
controls.hasClear = await page.locator('[data-wb-clear]').count();
controls.hasUploadAgain = await page.locator('[data-upload-again]').count();
controls.hasAppReset = await page.locator('[data-app-reset]').count();
controls.resetVisibleBeforeUpload = await page.locator('[data-app-reset]').isVisible();
await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await waitForOutcome(page);
controls.afterUpload = await readOutcome(page);
// run button
await page.locator('[data-wb-run]').click({ timeout: 5000 }).catch((e) => { controls.runClickError = String(e).split('\n')[0]; });
await page.waitForTimeout(900);
controls.afterRun = await readOutcome(page);
// upload again control -> file chooser
const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
await page.locator('[data-upload-again]').first().click({ timeout: 5000 }).catch((e) => { controls.uploadAgainClickError = String(e).split('\n')[0]; });
const chooser = await chooserPromise;
if (chooser) {
  await chooser.setFiles(path.join(CORPUS, 'one-page.pdf'));
  await waitForOutcome(page);
  controls.afterUploadAgain = await readOutcome(page);
} else {
  controls.afterUploadAgain = { error: 'no filechooser event' };
}
// reset (Clear equivalent for preview tools)
controls.resetVisibleAfterUpload = await page.locator('[data-app-reset]').isVisible();
await page.locator('[data-app-reset]').click({ timeout: 5000 }).catch((e) => { controls.resetClickError = String(e).split('\n')[0]; });
await page.waitForTimeout(700);
controls.afterReset = await readOutcome(page);
controls.afterResetFileCount = await page.evaluate(() => document.querySelector('input[type=file]')?.files?.length ?? -1);
controls.afterResetStage = await page.evaluate(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage);
if (controls.afterResetStage === 'workspace' && controls.afterResetStage) {
  // force a run with no file through the form's submit path (Enter key equivalent)
  await page.evaluate(() => document.querySelector('form[data-workbench-tool]')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await page.waitForTimeout(800);
  controls.afterEmptySubmit = await readOutcome(page);
}
controls.bucket = ctl;
results.push({ route: '/app/pdf-structure/', fixture: 'controls', controls });
await ctx.close();

// ---- Phase E: landing route basic + overflow at both viewports ----
for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const bucket = newBucket();
  const c2 = await browser.newContext({ viewport });
  const p2 = await c2.newPage();
  attach(p2, bucket);
  await p2.goto(`${BASE}/pdf-tools/pdf-structure/`, { waitUntil: 'networkidle' });
  const overflow = await overflowInfo(p2);
  const title = await p2.title();
  const h1 = await p2.locator('h1').first().innerText().catch(() => '');
  if (overflow.scrollWidth > overflow.innerWidth + 1) await shot(p2, `landing-overflow-${viewport.width}`);
  results.push({ route: '/pdf-tools/pdf-structure/', fixture: 'landing', viewport, title, h1, overflow, ...bucket });
  await c2.close();
}

await browser.close();
fs.writeFileSync(path.join(SHOT_DIR, 'results.json'), JSON.stringify(results, null, 2));

// ---- Summary ----
console.log('=== DESKTOP APP RESULTS ===');
for (const [name, r] of Object.entries(desktop)) {
  const map = Object.fromEntries(r.rows.slice(1).map(([k, ...v]) => [k, v.join(' | ')]));
  const exp = EXPECT_PAGES[name];
  const flags = [];
  if (exp !== undefined && map.Pages !== String(exp)) flags.push(`PAGES expected ${exp} got ${map.Pages}`);
  if (name === 'protected.pdf' && map.Encrypted !== 'yes') flags.push(`ENCRYPTED expected yes got ${map.Encrypted}`);
  if (name === 'attachment.pdf' && map.Attachments !== '1') flags.push(`ATTACHMENTS expected 1 got ${map.Attachments}`);
  if (r.error) flags.push(`ERROR: ${r.error}`);
  console.log(`${name}: pages=${map.Pages} enc=${map.Encrypted} att=${map.Attachments} fonts=${map.Fonts} status=${r.status}${flags.length ? ' <<< ' + flags.join('; ') : ''}`);
  if (r.pageErrors.length) console.log(`   pageErrors: ${JSON.stringify(r.pageErrors)}`);
  if (r.console.length) console.log(`   console: ${JSON.stringify(r.console)}`);
}
console.log('=== INVALID ON LANDING ===');
for (const [name, r] of Object.entries(landing)) {
  console.log(`${name}: error="${r.error}" status=${r.status} rows=${r.rows.length} pageErrors=${JSON.stringify(r.pageErrors)} console=${JSON.stringify(r.console)}`);
}
console.log('=== MOBILE OVERFLOW ===');
for (const [name, r] of Object.entries(mobile)) {
  console.log(`${name}: scrollWidth=${r.overflow.scrollWidth} vw=${r.overflow.innerWidth} offenders=${JSON.stringify(r.overflow.offenders)} pages=${Object.fromEntries(r.rows.slice(1)).Pages} status=${r.status}`);
}
console.log('=== CONTROLS ===');
console.log(JSON.stringify({
  counts: { file: controls.hasFileInput, run: controls.hasRun, clear: controls.hasClear, uploadAgain: controls.hasUploadAgain, appReset: controls.hasAppReset },
  resetVisibleBeforeUpload: controls.resetVisibleBeforeUpload,
  resetVisibleAfterUpload: controls.resetVisibleAfterUpload,
  afterUpload: { status: controls.afterUpload.status, meta: controls.afterUpload.meta, rows: controls.afterUpload.rows.length },
  afterRun: { status: controls.afterRun.status, rows: controls.afterRun.rows.length },
  runClickError: controls.runClickError,
  uploadAgainClickError: controls.uploadAgainClickError,
  afterUploadAgain: { status: controls.afterUploadAgain.status, rows: controls.afterUploadAgain.rows.length, error: controls.afterUploadAgain.error },
  afterReset: { status: controls.afterReset.status, rows: controls.afterReset.rows.length, fileCount: controls.afterResetFileCount, stage: controls.afterResetStage },
  resetClickError: controls.resetClickError,
  afterEmptySubmit: controls.afterEmptySubmit,
  bucket: ctl,
}, null, 2));
console.log('=== LANDING ===');
for (const r of results.filter((x) => x.fixture === 'landing')) {
  console.log(`${r.viewport.width}px: title="${r.title}" h1="${r.h1}" scrollWidth=${r.overflow.scrollWidth} vw=${r.overflow.innerWidth} offenders=${JSON.stringify(r.overflow.offenders)}`);
}
