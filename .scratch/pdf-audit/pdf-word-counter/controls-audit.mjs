import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-word-counter';
const browser = await chromium.launch();
const report = {};

function wire(page, bucket) {
  page.on('console', m => { if (m.type() === 'error') bucket.push(`console.error: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => bucket.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on('requestfailed', r => bucket.push(`requestfailed: ${r.url().slice(-90)} ${r.failure()?.errorText}`));
}

async function open(viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const logs = [];
  wire(page, logs);
  await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
  return { ctx, page, logs };
}

async function tableState(page) {
  return page.evaluate(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const table = document.querySelector('table.wb-table');
    const rows = table ? [...table.rows].map(r => [...r.cells].map(c => c.textContent).join('|')) : null;
    return { error: err && !err.hidden ? err.textContent : null, meta: meta?.hidden ? null : meta?.textContent, rowCount: rows?.length ?? 0, total: rows?.at(-1) ?? null };
  });
}

// ── 1. Zoom controls, re-run, upload-again, drop zone ──────────────────────
{
  const { ctx, page, logs } = await open({ width: 1440, height: 1000 });
  const r = {};
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/twelve-pages.pdf`);
  await page.waitForSelector('table.wb-table');
  await page.waitForTimeout(600);
  const label = () => page.locator('[data-zoom-label]').textContent();
  r.zoomStart = await label();
  await page.click('[data-zoom-in]'); r.zoomAfterIn = await label();
  await page.click('[data-zoom-out]'); r.zoomAfterOut = await label();
  await page.click('[data-zoom-fit]'); r.zoomAfterFit = await label();
  // Fit twice should be stable
  await page.click('[data-zoom-fit]'); r.zoomAfterFit2 = await label();
  // Re-run via submit button
  await page.click('[data-wb-run]');
  await page.waitForTimeout(800);
  r.afterRerun = await tableState(page);
  // Upload again: intercept file chooser
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-upload-again]')]);
  await chooser.setFiles(`${CORPUS}/one-page.pdf`);
  await page.waitForFunction(() => document.querySelector('[data-generic-meta]')?.textContent?.includes('one-page.pdf'));
  await page.waitForTimeout(1200);
  r.afterUploadAgain = await tableState(page);
  r.afterUploadAgainPreview = await page.locator('[data-generic-meta]').textContent();
  // Drop zone: dispatch a drop with a File built in page context
  const bytes = [...fs.readFileSync(`${CORPUS}/mixed-sizes.pdf`)];
  await page.evaluate(async (bytes) => {
    const file = new File([new Uint8Array(bytes)], 'mixed-sizes.pdf', { type: 'application/pdf' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const target = document.querySelector('[data-wb-drop]');
    for (const type of ['dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
  }, bytes);
  await page.waitForFunction(() => document.querySelector('[data-generic-meta]')?.textContent?.includes('mixed-sizes.pdf'), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  r.afterDrop = await tableState(page);
  r.logs = logs;
  await page.screenshot({ path: `${OUT}/controls-desktop.png`, fullPage: true });
  report.controls = r;
  await ctx.close();
}

// ── 2. Invalid then valid recovery; no-file submit ─────────────────────────
{
  const { ctx, page, logs } = await open({ width: 1440, height: 1000 });
  const r = {};
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/corrupt.pdf`);
  await page.waitForSelector('[data-wb-error]:not([hidden])', { timeout: 20000 });
  r.corruptError = (await tableState(page)).error;
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/simple-3p.pdf`);
  await page.waitForSelector('table.wb-table', { timeout: 20000 });
  await page.waitForTimeout(800);
  r.afterRecovery = await tableState(page);
  r.logs = logs;
  report.recovery = r;
  await ctx.close();
}
{
  const { ctx, page, logs } = await open({ width: 1440, height: 1000 });
  const r = {};
  r.runVisibleBeforeFile = await page.locator('[data-wb-run]').isVisible();
  await page.evaluate(() => document.querySelector('form[data-workbench-tool]')?.requestSubmit());
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => ({
    error: document.querySelector('[data-wb-error]')?.hidden ? null : document.querySelector('[data-wb-error]')?.textContent,
    stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
    active: document.activeElement?.id || document.activeElement?.tagName,
  }));
  r.noFileSubmit = st;
  r.logs = logs;
  await page.screenshot({ path: `${OUT}/no-file-submit.png`, fullPage: true });
  report.noFile = r;
  await ctx.close();
}

// ── 3. Layout overflow at both viewports, both routes ──────────────────────
for (const [route, label] of [['/pdf-tools/pdf-word-counter/', 'landing'], ['/app/pdf-word-counter/', 'app']]) {
  for (const [vp, vpLabel] of [[{ width: 1440, height: 1000 }, 'desktop'], [{ width: 390, height: 844 }, 'mobile']]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    const logs = [];
    wire(page, logs);
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    if (label === 'app') {
      await page.setInputFiles('input[data-wb-file]', `${CORPUS}/sixty-pages.pdf`);
      await page.waitForSelector('table.wb-table', { timeout: 60000 });
      await page.waitForTimeout(800);
    }
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const vw = window.innerWidth;
      const offenders = [];
      for (const el of document.querySelectorAll('body *')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.right > vw + 1 || rect.left < -1) {
          offenders.push({ tag: el.tagName, cls: el.className?.toString().slice(0, 60), left: Math.round(rect.left), right: Math.round(rect.right), text: (el.textContent || '').trim().slice(0, 40) });
        }
      }
      return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, bodyScroll: document.body.scrollWidth, vw, offenders: offenders.slice(0, 12) };
    });
    const key = `${label}-${vpLabel}`;
    report[`layout-${key}`] = { overflow, logs };
    await page.screenshot({ path: `${OUT}/layout-${key}.png`, fullPage: true });
    await ctx.close();
  }
}

fs.writeFileSync(`${OUT}/controls-results.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
await browser.close();
