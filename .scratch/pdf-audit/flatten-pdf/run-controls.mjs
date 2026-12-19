import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/flatten-pdf';
const FIX = path.join(OUT, 'fixtures');
const EXTRA = path.join(OUT, 'extra');
const results = [];
const rec = (r) => { results.push(r); console.log(JSON.stringify(r)); };

async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const issues = [];
  page.on('pageerror', (e) => issues.push({ kind: 'pageerror', text: String(e) }));
  page.on('console', (m) => { if (m.type() === 'error') issues.push({ kind: 'console', text: m.text() }); });
  page.on('requestfailed', (r) => issues.push({ kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText}` }));
  return { context, page, issues };
}

const text = async (page, sel) => (await page.locator(sel).first().textContent().catch(() => ''))?.trim();

async function waitSettled(page, ms = 1500) { await page.waitForTimeout(ms); }

async function layoutCheck(page, tag, issues) {
  const info = await page.evaluate(() => {
    const doc = document.documentElement;
    const overflowX = doc.scrollWidth - doc.clientWidth;
    const clipped = [];
    const unreachable = [];
    for (const el of document.querySelectorAll('button, input, a, label, h1, h2, p, .radio-cell, .result-note')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > doc.clientWidth + 2 || r.left < -2) clipped.push({ tag: el.tagName, cls: el.className?.toString?.().slice(0, 60), text: (el.textContent || el.value || '').trim().slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
      if (el.matches('button, input, a') && (r.width < 8 || r.height < 8) && !/skip/i.test(el.textContent || '')) unreachable.push({ tag: el.tagName, text: (el.textContent || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) });
    }
    return { overflowX, clientWidth: doc.clientWidth, clipped, unreachable };
  });
  const r = { tag, ...info };
  if (info.overflowX > 1 || info.clipped.length) {
    await page.screenshot({ path: path.join(OUT, `layout-${tag}.png`), fullPage: true });
    r.screenshot = path.join(OUT, `layout-${tag}.png`);
  }
  rec({ check: 'layout', ...r, issues });
  return r;
}

const browser = await chromium.launch();
try {
  // ---------- initial state + choose button ----------
  {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/app/flatten-pdf/');
    await waitSettled(page, 1000);
    rec({
      check: 'initial-state', route: '/app/flatten-pdf/',
      chooseVisible: await page.locator('#choose-pdf').isVisible(),
      chooseDisabled: await page.locator('#choose-pdf').isDisabled(),
      runDisabled: await page.locator('button[data-run]').isDisabled(),
      runVisible: await page.locator('button[data-run]').isVisible(),
      modeFormChecked: await page.locator('input[name=mode][value=form]').isChecked(),
      issues,
    });
    await layoutCheck(page, 'app-desktop-initial', issues);
    // file chooser opens from Choose PDF
    let chooser = false;
    try { const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.locator('#choose-pdf').click()]); chooser = !!fc; } catch {}
    rec({ check: 'choose-pdf-opens-chooser', chooser, issues });
    // cancel path: nothing selected
    rec({ check: 'no-selection-after-cancel', workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(), issues });
    await context.close();
  }

  // ---------- select, clear, upload-again, reset ----------
  {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/app/flatten-pdf/');
    await page.setInputFiles('input[data-file]', path.join(CORPUS, 'simple-3p.pdf'));
    await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 10000 });
    const selected = await text(page, '[data-files]');
    const meta = await text(page, '[data-generic-meta]');
    rec({ check: 'selection-shown', selected, meta, runDisabled: await page.locator('button[data-run]').isDisabled(), issues });
    // clear: present in DOM but the controls area is display:none while the workspace is open
    const clearState = await page.locator('[data-clear]').evaluate((el) => ({ hidden: el.hidden, visible: !!el.getClientRects().length }));
    rec({ check: 'clear-selection', clearState, controlsDisplay: await page.locator('[data-controls]').evaluate((el) => getComputedStyle(el).display), issues });
    // reselect, upload again opens chooser
    await page.setInputFiles('input[data-file]', path.join(CORPUS, 'one-page.pdf'));
    await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 10000 });
    let chooser2 = false;
    try { const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.locator('[data-upload-again]').click()]); chooser2 = !!fc; } catch {}
    rec({ check: 'upload-again-opens-chooser', chooser2, issues });
    // reset tool
    await page.locator('[data-app-reset]').click();
    await waitSettled(page, 300);
    rec({ check: 'reset-tool', workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(), issues });
    await context.close();
  }

  // ---------- invalid file inputs ----------
  const invalid = [
    ['wrong-type-html', path.join(CORPUS, 'rich.html')],
    ['oversized-11mb', path.join(EXTRA, 'big.pdf')],
    ['zero-byte', path.join(CORPUS, 'zero-byte.pdf')],
  ];
  for (const [name, file] of invalid) {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/app/flatten-pdf/');
    await page.setInputFiles('input[data-file]', file);
    await waitSettled(page, 800);
    const err = await text(page, '[data-group-error]');
    const workspaceVisible = await page.locator('[data-generic-workspace]').isVisible();
    rec({ check: 'invalid-input', name, error: err, workspaceVisible, issues });
    if (!workspaceVisible) {
      // choose a valid file afterwards: does the tool recover?
      await page.setInputFiles('input[data-file]', path.join(CORPUS, 'one-page.pdf'));
      await waitSettled(page, 500);
      rec({ check: 'recover-after-invalid', name, workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(), errorNow: await text(page, '[data-group-error]'), issues });
    }
    await context.close();
  }

  // ---------- no-pages pdf ----------
  {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/app/flatten-pdf/');
    await page.setInputFiles('input[data-file]', path.join(EXTRA, 'no-pages.pdf'));
    await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    const runDisabled = await page.locator('button[data-run]').isDisabled();
    let err = null;
    if (!runDisabled) {
      await page.locator('button[data-run]').click();
      await page.locator('[data-error]').waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
      err = await text(page, '[data-error]');
    }
    rec({ check: 'no-pages-pdf', runDisabled, error: err, groupError: await text(page, '[data-group-error]'), issues });
    await context.close();
  }

  // ---------- drag & drop ----------
  {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/app/flatten-pdf/');
    const bytes = [...fs.readFileSync(path.join(CORPUS, 'one-page.pdf'))];
    const dropped = await page.evaluate(async (data) => {
      const zone = document.querySelector('[data-drop-zone]');
      if (!zone) return 'no drop zone';
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(data)], 'dropped.pdf', { type: 'application/pdf' }));
      for (const type of ['dragenter', 'dragover', 'drop']) {
        zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      }
      await new Promise((r) => setTimeout(r, 500));
      return 'dispatched';
    }, bytes);
    await waitSettled(page, 800);
    rec({ check: 'drag-drop', dropped, workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(), filesText: await text(page, '[data-files]'), issues });
    await context.close();
  }

  // ---------- landing route functional ----------
  {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/pdf-tools/flatten-pdf/');
    await page.setInputFiles('input[data-file]', path.join(FIX, 'filled-form.pdf'));
    await page.locator('input[name=mode][value=form]').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('button[data-run]').click();
    await page.locator('[data-results]').waitFor({ state: 'visible', timeout: 60000 });
    rec({ check: 'landing-route-run', note: await text(page, '.result-note'), downloadLink: await page.getByRole('link', { name: /Download PDF/ }).first().isVisible(), issues });
    await context.close();
  }

  // ---------- mobile layout with workspace + result ----------
  for (const route of ['/app/flatten-pdf/', '/pdf-tools/flatten-pdf/']) {
    const { context, page, issues } = await newPage(browser, { width: 390, height: 844 });
    await page.goto(BASE + route);
    await layoutCheck(page, `mobile${route.replaceAll('/', '-')}-initial`, issues);
    await page.setInputFiles('input[data-file]', path.join(FIX, 'filled-form.pdf'));
    await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 10000 });
    await layoutCheck(page, `mobile${route.replaceAll('/', '-')}-workspace`, issues);
    await page.locator('button[data-run]').click();
    await page.locator('[data-results]').waitFor({ state: 'visible', timeout: 60000 });
    await layoutCheck(page, `mobile${route.replaceAll('/', '-')}-result`, issues);
    // can the user reach the download link on mobile?
    const link = page.getByRole('link', { name: /Download PDF/ }).first();
    await link.scrollIntoViewIfNeeded();
    rec({ check: 'mobile-download-reachable', route, visible: await link.isVisible(), inViewport: await link.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), issues });
    await context.close();
  }

  // ---------- desktop layout with workspace + result on landing ----------
  {
    const { context, page, issues } = await newPage(browser);
    await page.goto(BASE + '/pdf-tools/flatten-pdf/');
    await layoutCheck(page, 'landing-desktop-initial', issues);
    await page.setInputFiles('input[data-file]', path.join(FIX, 'filled-form.pdf'));
    await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 10000 });
    await layoutCheck(page, 'landing-desktop-workspace', issues);
    await context.close();
  }
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'controls-results.json'), JSON.stringify(results, null, 2));
}
