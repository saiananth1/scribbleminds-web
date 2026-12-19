import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-color-space';
const APP = `${BASE}/app/pdf-color-space/`;
const LANDING = `${BASE}/pdf-tools/pdf-color-space/`;

const PDFS = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf',
  'not-a-pdf.pdf', 'protected.pdf',
];
const NON_PDFS = ['bom.csv', 'rich.html', 'unicode.txt', 'complex.md', 'empty.csv'];

const browser = await chromium.launch();
const summary = [];

async function open(viewport, label) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
  await page.goto(APP, { waitUntil: 'networkidle' });
  return { page, logs, label };
}

async function runFile(ctx, file, { screenshot = false } = {}) {
  const { page, logs } = ctx;
  await page.goto(APP, { waitUntil: 'networkidle' });
  logs.length = 0;
  const name = path.basename(file);
  await page.setInputFiles('input[type=file]', file);
  await page.waitForTimeout(300);
  const runVisible = await page.locator('.wb-run-btn').isVisible().catch(() => false);
  if (runVisible) await page.click('.wb-run-btn');
  try {
    await page.waitForFunction(() => {
      const err = document.querySelector('[data-wb-error]');
      const out = document.querySelector('[data-wb-output]');
      const status = document.querySelector('[data-wb-status]');
      return (err && !err.hidden && err.textContent.trim()) || (out && out.children.length) || (status && /error|check input/i.test(status.textContent));
    }, null, { timeout: 90000 });
  } catch { /* timed out */ }
  await page.waitForTimeout(1200);
  const error = await page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
  const status = await page.locator('[data-wb-status]').first().evaluate((el) => el.textContent.trim()).catch(() => '');
  const meta = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  const rows = await page.locator('[data-wb-output] table tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
  const outputText = await page.locator('[data-wb-output]').first().innerText().catch(() => '');
  const links = await page.locator('a[download]').evaluateAll((as) => as.map((a) => ({ text: a.textContent.trim(), download: a.getAttribute('download') })));
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  const shot = screenshot ? `${OUT}/${name.replace(/[^\w.-]+/g, '_')}-${ctx.label}.png` : null;
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  const record = { file: name, viewport: ctx.label, runVisible, error, status, meta, rows, outputText: outputText.slice(0, 800), links, logs: [...logs], overflow, shot };
  summary.push(record);
  return record;
}

const compact = (r) => JSON.stringify({ error: r.error, status: r.status, meta: r.meta, rows: r.rows, logs: r.logs, overflow: r.overflow, shot: r.shot });

// ---------- 1. Every corpus PDF, desktop ----------
const desktop = await open({ width: 1440, height: 1000 }, 'desktop');
for (const pdf of PDFS) {
  const rec = await runFile(desktop, `${CORPUS}/${pdf}`);
  console.log(`[desktop] ${pdf}: ${compact(rec)}`);
}

// ---------- 2. Non-PDF files through the picker ----------
for (const f of NON_PDFS) {
  const rec = await runFile(desktop, `${CORPUS}/${f}`, { screenshot: true });
  console.log(`[non-pdf] ${f}: ${compact(rec)}`);
}

// ---------- 3. Empty submit ----------
await desktop.page.goto(APP, { waitUntil: 'networkidle' });
desktop.logs.length = 0;
const runBtn = desktop.page.locator('.wb-run-btn');
const runAttached = await runBtn.count();
const runVisible = runAttached ? await runBtn.isVisible().catch(() => false) : false;
let emptySubmitError = null;
if (runVisible) {
  await runBtn.click();
  await desktop.page.waitForTimeout(1500);
  emptySubmitError = await desktop.page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
}
console.log(`[empty submit] runAttached=${runAttached} runVisible=${runVisible} error=${JSON.stringify(emptySubmitError)} logs=${JSON.stringify(desktop.logs)}`);
await desktop.page.screenshot({ path: `${OUT}/empty-submit-desktop.png`, fullPage: true });

// ---------- 4. Re-run controls: upload again / reset ----------
const recImages = await runFile(desktop, `${CORPUS}/images.pdf`);
const uploadAgain = desktop.page.locator('[data-upload-again]').first();
const uploadAgainVisible = await uploadAgain.isVisible().catch(() => false);
let runVisibleAfterUploadAgain = null;
if (uploadAgainVisible) {
  await uploadAgain.click();
  await desktop.page.waitForTimeout(600);
  runVisibleAfterUploadAgain = await desktop.page.locator('.wb-run-btn').isVisible().catch(() => false);
}
console.log(`[upload again] visible=${uploadAgainVisible} runVisibleAfter=${runVisibleAfterUploadAgain}`);

await runFile(desktop, `${CORPUS}/images.pdf`);
const resetBtn = desktop.page.locator('.app-reset-btn').first();
const resetVisible = await resetBtn.isVisible().catch(() => false);
let mainAfterReset = null;
if (resetVisible) {
  await resetBtn.click();
  await desktop.page.waitForTimeout(700);
  mainAfterReset = (await desktop.page.locator('main').innerText()).slice(0, 300);
}
console.log(`[reset] visible=${resetVisible} mainAfter=${JSON.stringify(mainAfterReset)}`);
await desktop.page.screenshot({ path: `${OUT}/after-reset-desktop.png`, fullPage: true });

// ---------- 5. Mobile pass ----------
const mobile = await open({ width: 390, height: 844 }, 'mobile');
for (const pdf of ['simple-3p.pdf', 'images.pdf', 'scanned.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'protected.pdf', 'sixty-pages.pdf']) {
  const rec = await runFile(mobile, `${CORPUS}/${pdf}`, { screenshot: true });
  console.log(`[mobile] ${pdf}: ${compact(rec)}`);
}

// ---------- 6. Landing page layout ----------
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
  await page.goto(LANDING, { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  const title = await page.title();
  const h1 = await page.locator('h1').first().textContent();
  console.log(`[landing ${label}] title=${JSON.stringify(title)} h1=${JSON.stringify(h1)} overflow=${JSON.stringify(overflow)} logs=${JSON.stringify(logs)}`);
  await page.screenshot({ path: `${OUT}/landing-${label}.png`, fullPage: true });
  await page.close();
}

// ---------- 7. App empty-state layout both viewports ----------
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  await page.goto(APP, { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  console.log(`[app empty ${label}] overflow=${JSON.stringify(overflow)}`);
  await page.screenshot({ path: `${OUT}/app-empty-${label}.png`, fullPage: true });
  await page.close();
}

await fs.writeFile(`${OUT}/summary-audit.json`, JSON.stringify(summary, null, 2));
await browser.close();
