// Playwright audit for pdf-fonts: corpus runs, controls, console/network errors, layout.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts';
const APP = `${BASE}/app/pdf-fonts/`;
const LANDING = `${BASE}/pdf-tools/pdf-fonts/`;

const PDFS = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf',
  'protected.pdf',
];

const results = [];
const controls = {};
const layouts = [];
const consoleIssues = [];
const jsonl = path.join(OUT, 'results.jsonl');
fs.writeFileSync(jsonl, '');

function record(entry) {
  fs.appendFileSync(jsonl, JSON.stringify(entry) + '\n');
}

function attach(page, tag) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleIssues.push({ tag, kind: 'console.error', text: msg.text() });
  });
  page.on('pageerror', (err) => consoleIssues.push({ tag, kind: 'pageerror', text: String(err) }));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith(BASE) || url.startsWith('data:')) {
      consoleIssues.push({ tag, kind: 'requestfailed', text: `${url} :: ${req.failure()?.errorText}` });
    }
  });
}

async function waitSettled(page, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const state = await page.evaluate(() => {
      const err = document.querySelector('[data-wb-error]');
      const errVisible = err && !err.hasAttribute('hidden') && err.textContent.trim();
      const status = document.querySelector('[data-wb-status]')?.textContent?.trim() ?? '';
      const table = document.querySelector('[data-wb-output] table');
      const meta = document.querySelector('[data-wb-meta]');
      const metaText = meta && !meta.hasAttribute('hidden') ? meta.textContent.trim() : '';
      return { err: errVisible ? err.textContent.trim() : '', status, hasTable: !!table, metaText };
    });
    if (state.err) return { ...state, outcome: 'error' };
    if (state.status && state.status !== 'Processing…' && (state.hasTable || state.metaText)) {
      return { ...state, outcome: 'ok' };
    }
    await page.waitForTimeout(150);
  }
  const status = await page.locator('[data-wb-status]').textContent().catch(() => '');
  return { outcome: 'timeout', status: status ?? '' };
}

async function readOutput(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) =>
      [...tr.querySelectorAll('th,td')].map((c) => c.textContent.trim()),
    );
    const metaEl = document.querySelector('[data-wb-meta]');
    const meta = metaEl && !metaEl.hasAttribute('hidden') ? metaEl.textContent.trim() : '';
    const errEl = document.querySelector('[data-wb-error]');
    const err = errEl && !errEl.hasAttribute('hidden') ? errEl.textContent.trim() : '';
    const status = document.querySelector('[data-wb-status]')?.textContent?.trim() ?? '';
    return { rows, meta, err, status };
  });
}

async function runFile(browser, file, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const tag = `${path.basename(file)}@${viewport.width}`;
  attach(page, tag);
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  const input = page.locator('input[type=file]');
  await input.waitFor({ state: 'attached' });
  await input.setInputFiles(path.join(CORPUS, file));
  const settled = await waitSettled(page);
  const output = await readOutput(page);
  const overflow = await page.evaluate(() => ({
    docWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  const big = ['sixty-pages.pdf', 'twelve-pages.pdf'].includes(file);
  await page.screenshot({ path: path.join(OUT, `shot-${file.replace(/\.pdf$/i, '')}-${viewport.width}.png`), fullPage: !big });
  await ctx.close();
  const entry = { kind: 'corpus', file, viewport: viewport.width, settled: settled.outcome, ...output, overflow };
  record(entry);
  results.push(entry);
  return entry;
}

async function layoutCheck(browser, url, viewport, label) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const tag = `layout-${label}@${viewport.width}`;
  attach(page, tag);
  await page.goto(url, { waitUntil: 'networkidle' });
  const info = await page.evaluate(() => {
    const doc = document.documentElement;
    const overflowing = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.display === 'none' || style.visibility === 'hidden') return false;
      return r.right > window.innerWidth + 1 || r.left < -1;
    }).slice(0, 15).map((el) => {
      const r = el.getBoundingClientRect();
      return `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} [${Math.round(r.left)}..${Math.round(r.right)}]`;
    });
    return { docWidth: doc.scrollWidth, innerWidth: window.innerWidth, overflowing };
  });
  await page.screenshot({ path: path.join(OUT, `layout-${label}-${viewport.width}.png`) });
  await ctx.close();
  const entry = { kind: 'layout', label, viewport: viewport.width, ...info };
  record(entry);
  layouts.push(entry);
  return entry;
}

async function controlsCheck(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  attach(page, 'controls');
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  const input = page.locator('input[type=file]');
  await input.waitFor({ state: 'attached' });
  const out = {};
  const runBtn = page.locator('[data-wb-run]');
  out.runDisabledInitially = await runBtn.isDisabled();
  out.clearButtonCount = await page.locator('[data-wb-clear]').count();

  // load a file
  await input.setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
  await waitSettled(page);
  out.afterLoad = await readOutput(page);
  out.runDisabledAfterLoad = await runBtn.isDisabled();

  // "Upload again" opens the file chooser; choose scanned.pdf and confirm it re-runs
  const uploadAgain = page.locator('[data-upload-again]').first();
  out.uploadAgainVisible = await uploadAgain.isVisible().catch(() => false);
  if (out.uploadAgainVisible) {
    const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
    await uploadAgain.click();
    const chooser = await chooserPromise;
    out.uploadAgainOpensChooser = Boolean(chooser);
    if (chooser) {
      await chooser.setFiles(path.join(CORPUS, 'scanned.pdf'));
      await waitSettled(page);
      out.afterUploadAgain = await readOutput(page);
    }
  }

  // manual run
  await runBtn.click();
  await page.waitForTimeout(300);
  const settled2 = await waitSettled(page);
  out.afterManualRun = { settled: settled2.outcome, ...(await readOutput(page)) };

  // zoom controls
  const zoomBefore = await page.evaluate(() => document.querySelector('.converter-preview-stage canvas')?.getBoundingClientRect().width ?? 0);
  const plus = page.locator('button[aria-label*="oom" i], button:has-text("+")').first();
  const minus = page.locator('button:has-text("−"), button:has-text("-")').first();
  const fit = page.locator('button:has-text("Fit")').first();
  out.zoomControls = { plus: await plus.count(), minus: await minus.count(), fit: await fit.count() };
  if (await plus.count()) { await plus.click(); await page.waitForTimeout(300); }
  const zoomAfterPlus = await page.evaluate(() => document.querySelector('.converter-preview-stage canvas')?.getBoundingClientRect().width ?? 0);
  if (await minus.count()) { await minus.click(); await page.waitForTimeout(300); }
  const zoomAfterMinus = await page.evaluate(() => document.querySelector('.converter-preview-stage canvas')?.getBoundingClientRect().width ?? 0);
  if (await fit.count()) { await fit.click(); await page.waitForTimeout(300); }
  const zoomAfterFit = await page.evaluate(() => document.querySelector('.converter-preview-stage canvas')?.getBoundingClientRect().width ?? 0);
  out.zoom = { zoomBefore, zoomAfterPlus, zoomAfterMinus, zoomAfterFit };

  await page.screenshot({ path: path.join(OUT, 'controls-final.png') });
  await ctx.close();
  record({ kind: 'controls', ...out });
  Object.assign(controls, out);
  return out;
}

const browser = await chromium.launch();
try {
  for (const file of PDFS) await runFile(browser, file, { width: 1440, height: 1000 });
  for (const file of ['simple-3p.pdf', 'scanned.pdf', 'tables.pdf', 'protected.pdf', 'not-a-pdf.pdf']) {
    await runFile(browser, file, { width: 390, height: 844 });
  }
  await controlsCheck(browser);
  await layoutCheck(browser, APP, { width: 1440, height: 1000 }, 'app');
  await layoutCheck(browser, APP, { width: 390, height: 844 }, 'app');
  await layoutCheck(browser, LANDING, { width: 1440, height: 1000 }, 'landing');
  await layoutCheck(browser, LANDING, { width: 390, height: 844 }, 'landing');
  fs.writeFileSync(path.join(OUT, 'console-issues.json'), JSON.stringify(consoleIssues, null, 2));
  console.log('DONE');
  console.log('consoleIssues:', JSON.stringify(consoleIssues, null, 2));
} finally {
  await browser.close();
}
