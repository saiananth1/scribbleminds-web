import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-attachments';
const APP = `${BASE}/app/pdf-attachments/`;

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
  await page.waitForTimeout(250);
  await page.click('.wb-run-btn');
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
  const output = await page.locator('[data-wb-output]').first().innerText().catch(() => '');
  const rows = await page.locator('[data-wb-output] table tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
  const links = await page.locator('a[download]').evaluateAll((as) => as.map((a) => ({ text: a.textContent.trim(), download: a.getAttribute('download') })));
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  const shot = screenshot ? `${OUT}/${name.replace(/\.pdf$/, '')}-${ctx.label}.png` : null;
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  const record = { file: name, viewport: ctx.label, error, status, output: output.slice(0, 500), rows, links, logs: [...logs], overflow, shot };
  summary.push(record);
  return record;
}

async function downloadAll(ctx) {
  const { page } = ctx;
  const links = await page.locator('a[download]').count();
  const saved = [];
  for (let i = 0; i < links; i += 1) {
    const link = page.locator('a[download]').nth(i);
    const name = await link.getAttribute('download');
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const target = `${OUT}/download-${i}-${name}`;
    await download.saveAs(target);
    saved.push({ name, suggested: download.suggestedFilename(), target, size: (await fs.stat(target)).size });
  }
  return saved;
}

// ---------- 1. Every corpus PDF, desktop ----------
const desktop = await open({ width: 1440, height: 1000 }, 'desktop');
for (const pdf of PDFS) {
  const rec = await runFile(desktop, `${CORPUS}/${pdf}`);
  console.log(`[desktop] ${pdf}: error=${JSON.stringify(rec.error)} status=${JSON.stringify(rec.status)} rows=${JSON.stringify(rec.rows)} links=${JSON.stringify(rec.links)} logs=${JSON.stringify(rec.logs)} overflow=${JSON.stringify(rec.overflow)}`);
}

// ---------- 2. attachment.pdf download verification ----------
let attRec = await runFile(desktop, `${CORPUS}/attachment.pdf`);
let saved = await downloadAll(desktop);
const expected = Buffer.from('hello attachment');
for (const s of saved) {
  const actual = await fs.readFile(s.target);
  console.log(`[attachment.pdf download] saved=${JSON.stringify(s)} expectedLen=${expected.length} actualLen=${actual.length} equal=${actual.equals(expected)} head=${actual.subarray(0, 8).toString('hex')}`);
}

// ---------- 3. multi-attachment fixture ----------
attRec = await runFile(desktop, `${OUT}/multi-attachment.pdf`);
saved = await downloadAll(desktop);
for (const s of saved) {
  const actual = await fs.readFile(s.target);
  console.log(`[multi download] saved=${JSON.stringify(s)} head=${actual.subarray(0, 8).toString('hex')}`);
}

// ---------- 4. empty submit ----------
await desktop.page.goto(APP, { waitUntil: 'networkidle' });
const runBtn = desktop.page.locator('.wb-run-btn');
console.log('[empty submit] run button visible=', await runBtn.isVisible(), 'enabled=', await runBtn.isEnabled());
if (await runBtn.isVisible()) {
  await runBtn.click();
  await desktop.page.waitForTimeout(1500);
  console.log('[empty submit] error=', JSON.stringify(await desktop.page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim()))));
}
console.log('[empty submit] logs=', JSON.stringify(desktop.logs));
await desktop.page.screenshot({ path: `${OUT}/empty-submit.png`, fullPage: true });

// ---------- 5. Upload again control ----------
await runFile(desktop, `${CORPUS}/attachment.pdf`);
const uploadAgain = desktop.page.locator('[data-upload-again]').first();
console.log('[upload again] visible=', await uploadAgain.isVisible());
if (await uploadAgain.isVisible()) {
  await uploadAgain.click();
  await desktop.page.waitForTimeout(500);
  console.log('[upload again] after click body=', JSON.stringify((await desktop.page.locator('main').innerText()).slice(0, 300)));
}

// ---------- 6. Export As control ----------
await runFile(desktop, `${CORPUS}/attachment.pdf`);
const exportBtn = desktop.page.getByRole('button', { name: 'Export As' });
console.log('[export] visible=', await exportBtn.isVisible());
if (await exportBtn.isVisible()) {
  await exportBtn.click();
  const pngItem = desktop.page.getByRole('button', { name: 'Image (.png)' });
  console.log('[export] png item visible=', await pngItem.isVisible());
  try {
    const [dl] = await Promise.all([desktop.page.waitForEvent('download', { timeout: 10000 }), pngItem.click()]);
    const target = `${OUT}/export-preview.png`;
    await dl.saveAs(target);
    console.log('[export] saved', dl.suggestedFilename(), (await fs.stat(target)).size);
  } catch (e) {
    console.log('[export] no download:', e.message.split('\n')[0]);
  }
}

// ---------- 7. Mobile pass ----------
const mobile = await open({ width: 390, height: 844 }, 'mobile');
for (const pdf of ['simple-3p.pdf', 'attachment.pdf', 'protected.pdf', 'corrupt.pdf']) {
  const rec = await runFile(mobile, `${CORPUS}/${pdf}`, { screenshot: true });
  console.log(`[mobile] ${pdf}: error=${JSON.stringify(rec.error)} rows=${JSON.stringify(rec.rows)} overflow=${JSON.stringify(rec.overflow)} shot=${rec.shot}`);
}

// ---------- 8. Landing page layout ----------
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/pdf-tools/pdf-attachments/`, { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  const title = await page.title();
  const h1 = await page.locator('h1').first().textContent();
  console.log(`[landing ${label}] title=${JSON.stringify(title)} h1=${JSON.stringify(h1)} overflow=${JSON.stringify(overflow)} logs=${JSON.stringify(logs)}`);
  await page.screenshot({ path: `${OUT}/landing-${label}.png`, fullPage: true });
  await page.close();
}

await fs.writeFile(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
await browser.close();
