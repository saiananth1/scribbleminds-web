import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

// The assigned shared server on 4361 was no longer listening when this audit ran;
// the running dev server on 4321 serves this same working directory (verified by
// matching <main> markup and Astro source attributes).
export const BASE = 'http://127.0.0.1:4321';
export const CORPUS = '.scratch/pdf-edge-corpus/files';
export const OUT = '.scratch/pdf-audit/compress-pdf';
export const VIEWPORT = { width: 1440, height: 1000 };

export function record(page) {
  const logs = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    const url = r.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    logs.push(`requestfailed: ${url} ${r.failure()?.errorText ?? ''}`);
  });
  return logs;
}

export async function open(browser, { viewport = VIEWPORT, url = `${BASE}/app/compress-pdf/` } = {}) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = record(page);
  await page.goto(url, { waitUntil: 'networkidle' });
  // The dev-only Astro toolbar overlays the page bottom and intercepts clicks;
  // remove it so layout/control checks see the tool itself.
  await page.evaluate(() => document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove()));
  return { page, logs };
}

export async function selectFile(page, filePath) {
  await page.setInputFiles('input[data-file]', filePath);
}

/** Wait until the estimate settles (busy cleared) or is hidden, or an error shows. */
export async function settle(page, timeout = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const state = await page.evaluate(() => {
      const est = document.querySelector('[data-compress-estimate]');
      const run = document.querySelector('[data-run]');
      const groupError = document.querySelector('[data-group-error]');
      const summary = document.querySelector('[data-error-summary] [data-error]');
      const status = document.querySelector('[data-status]');
      return {
        estHidden: est ? est.hidden : true,
        estBusy: est?.getAttribute('aria-busy') === 'true',
        estText: est ? est.textContent.replace(/\s+/g, ' ').trim() : '',
        runDisabled: run ? run.disabled : true,
        groupError: groupError?.textContent.trim() ?? '',
        summary: summary?.textContent.trim() ?? '',
        status: status?.textContent.trim() ?? '',
      };
    });
    if (!state.estBusy && (state.estHidden || state.estText)) return state;
    if (state.groupError) return state;
    await page.waitForTimeout(250);
  }
  throw new Error('estimate never settled');
}

export async function readUi(page) {
  return page.evaluate(() => {
    const est = document.querySelector('[data-compress-estimate]');
    const run = document.querySelector('[data-run]');
    const results = document.querySelector('[data-results]');
    const list = document.querySelector('[data-result-list]');
    const summary = document.querySelector('[data-error-summary] [data-error]');
    const groupError = document.querySelector('[data-group-error]');
    const status = document.querySelector('[data-status]');
    return {
      estimate: est && !est.hidden ? est.textContent.replace(/\s+/g, ' ').trim() : null,
      estimateReduced: est?.hasAttribute('data-reduced') ?? false,
      runDisabled: run ? run.disabled : true,
      resultsHidden: results ? results.hidden : true,
      resultText: list ? list.innerText.replace(/\n+/g, ' | ').trim() : '',
      readyText: document.querySelector('[data-pdf-ready]')?.innerText.replace(/\n+/g, ' | ').trim() ?? '',
      summary: summary?.textContent.trim() ?? '',
      groupError: groupError?.textContent.trim() ?? '',
      status: status?.textContent.trim() ?? '',
    };
  });
}

/** Run the selected file at the given level and download the result if one appears. */
export async function compress(page, { level = 'basic', savePath, timeout = 90000 } = {}) {
  if (level !== 'basic') {
    await page.check(`input[name="level"][value="${level}"]`);
    await settle(page);
  }
  await page.click('[data-run]');
  const before = Date.now();
  let ui;
  while (Date.now() - before < timeout) {
    ui = await readUi(page);
    if (!ui.resultsHidden || ui.summary) break;
    await page.waitForTimeout(300);
  }
  const result = { ui, download: null, logs: [] };
  if (ui && !ui.resultsHidden) {
    const link = page.locator('[data-result-list] a[download]').first();
    if (await link.count()) {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }),
        link.click(),
      ]);
      const target = savePath ?? path.join(OUT, `download-${Date.now()}-${download.suggestedFilename()}`);
      await download.saveAs(target);
      result.download = { suggestedFilename: download.suggestedFilename(), path: target, failure: await download.failure() };
    }
  }
  return result;
}

export function saveJson(name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));
}

export async function launch() {
  return chromium.launch();
}
