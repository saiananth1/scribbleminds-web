import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-color-space';
const APP = `${BASE}/app/pdf-color-space/`;

const PDFS = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf',
  'not-a-pdf.pdf', 'protected.pdf',
];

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
  const runVisible = await page.locator('.wb-run-btn').isVisible();
  if (runVisible) await page.click('.wb-run-btn');
  try {
    await page.waitForFunction(() => {
      const err = document.querySelector('[data-wb-error]');
      const out = document.querySelector('[data-wb-output]');
      const status = document.querySelector('[data-wb-status]');
      return (err && !err.hidden && err.textContent.trim()) || (out && out.children.length) || (status && /error|check input/i.test(status.textContent));
    }, null, { timeout: 60000 });
  } catch { /* timed out */ }
  await page.waitForTimeout(1200);
  const error = await page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim()));
  const status = await page.locator('[data-wb-status]').first().evaluate((el) => el.textContent.trim());
  const meta = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  const rows = await page.locator('[data-wb-output] table tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
  const outputText = await page.locator('[data-wb-output]').first().innerText().catch(() => '');
  const links = await page.locator('a[download]').evaluateAll((as) => as.map((a) => ({ text: a.textContent.trim(), download: a.getAttribute('download') })));
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  const shot = screenshot ? `${OUT}/${name.replace(/\.pdf$/, '')}-${ctx.label}.png` : null;
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  const record = { file: name, viewport: ctx.label, runVisible, error, status, meta, rows, outputText: outputText.slice(0, 800), links, logs: [...logs], overflow, shot };
  summary.push(record);
  return record;
}

// ---------- 1. Every corpus PDF, desktop ----------
const desktop = await open({ width: 1440, height: 1000 }, 'desktop');
for (const pdf of PDFS) {
  const rec = await runFile(desktop, `${CORPUS}/${pdf}`);
  console.log(`[desktop] ${pdf}: runVisible=${rec.runVisible} error=${JSON.stringify(rec.error)} status=${JSON.stringify(rec.status)} meta=${JSON.stringify(rec.meta)} rows=${JSON.stringify(rec.rows)} logs=${JSON.stringify(rec.logs)} overflow=${JSON.stringify(rec.overflow)}`);
}

// ---------- 2. Non-PDF files through the picker ----------
for (const f of ['bom.csv', 'rich.html', 'unicode.txt', 'complex.md', 'empty.csv']) {
  const rec = await runFile(desktop, `${CORPUS}/${f}`, { screenshot: true });
  console.log(`[non-pdf] ${f}: runVisible=${rec.runVisible} error=${JSON.stringify(rec.error)} status=${JSON.stringify(rec.status)} meta=${JSON.stringify(rec.meta)} rows=${JSON.stringify(rec.rows)} logs=${JSON.stringify(rec.logs)} shot=${rec.shot}`);
}

// ---------- 3. Empty submit ----------
await desktop.page.goto(APP, { waitUntil: 'networkidle' });
const runBtn = desktop.page.locator('.wb-run-btn');
console.log('[empty submit] run button attached=', await runBtn.count(), 'visible=', await runBtn.isVisible().catch(() => false));
if (await runBtn.isVisible().catch(() => false)) {
  await runBtn.click();
  await desktop.page.waitForTimeout(1500);
  console.log('[empty submit] error=', JSON.stringify(await desktop.page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim()))));
}
console.log('[empty submit] logs=', JSON.stringify(desktop.logs));
await desktop.page.screenshot({ path: `${OUT}/empty-submit.png`, fullPage: true });

// ---------- 4. Upload again / reset ----------
await runFile(desktop, `${CORPUS}/images.pdf`);
const uploadAgain = desktop.page.locator('[data-upload-again]').first();
console.log('[upload again] visible=', await uploadAgain.isVisible());
if (await uploadAgain.isVisible()) {
  await uploadAgain.click();
  await desktop.page.waitForTimeout(500);
  console.log('[upload again] run visible after=', await desktop.page.locator('.wb-run-btn').isVisible().catch(() => false));
}
const resetBtn = desktop.page.locator('.app-reset-btn').first();
console.log('[reset] visible=', await resetBtn.isVisible());
if (await resetBtn.isVisible()) {
  await resetBtn.click();
  await desktop.page.waitForTimeout(500);
  console.log('[reset] main text after=', JSON.stringify((await desktop.page.locator('main').innerText()).slice(0, 200)));
}

// ---------- 5. Mobile pass ----------
const mobile = await open({ width: 390, height: 844 }, 'mobile');
for (const pdf of ['simple-3p.pdf', 'images.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'protected.pdf', 'sixty-pages.pdf']) {
  const rec = await runFile(mobile, `${CORPUS}/${pdf}`, { screenshot: true });
  console.log(`[mobile] ${pdf}: error=${JSON.stringify(rec.error)} meta=${JSON.stringify(rec.meta)} rows=${JSON.stringify(rec.rows)} logs=${JSON.stringify(rec.logs)} overflow=${JSON.stringify(rec.overflow)} shot=${rec.shot}`);
}

// ---------- 6. Landing page layout ----------
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/pdf-tools/pdf-color-space/`, { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  const title = await page.title();
  const h1 = await page.locator('h1').first().textContent();
  console.log(`[landing ${label}] title=${JSON.stringify(title)} h1=${JSON.stringify(h1)} overflow=${JSON.stringify(overflow)} logs=${JSON.stringify(logs)}`);
  await page.screenshot({ path: `${OUT}/landing-${label}.png`, fullPage: true });
  await page.close();
}

await fs.writeFile(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
await browser.close();
