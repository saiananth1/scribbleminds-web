import { chromium } from 'playwright';
import { run } from '@arshad-shah/qpdf-wasm';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-restrict';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const APP = `${BASE}/app/pdf-restrict/`;

const browser = await chromium.launch();

async function capture({ label, file, password, toggles = {}, screenshot = true }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const log = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => log.pageErrors.push(String(e)));
  page.on('requestfailed', (r) => { const f = r.failure(); if (f && !/ERR_ABORTED/.test(f.errorText)) log.failedRequests.push(`${r.url()} ${f.errorText}`); });
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.locator('#wb-pdf-restrict-file').setInputFiles(file);
  await page.waitForSelector('form[data-wb-stage="workspace"]');
  for (const [k, v] of Object.entries(toggles)) {
    const box = page.locator(`#wb-pdf-restrict-${k}`);
    if (v) await box.check(); else await box.uncheck();
  }
  if (password !== undefined) await page.locator('#wb-pdf-restrict-password').fill(password);
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('#wb-error');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return (err && !err.hidden && err.textContent.trim()) || dl;
  }, null, { timeout: 60000 });
  const error = await page.locator('#wb-error').evaluate((el) => (el.hidden ? '' : el.textContent.trim()));
  const meta = await page.locator('[data-wb-meta]').evaluate((el) => (el.hidden ? '' : el.textContent.trim()));
  const link = page.locator('[data-wb-actions] a[download]').first();
  let savedAs = null;
  if (await link.count()) {
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    savedAs = path.join(OUT, 'downloads', `${label}.pdf`);
    await download.saveAs(savedAs);
  }
  if (screenshot) await page.screenshot({ path: path.join(OUT, `${label}.png`) });
  await context.close();
  return { label, error, meta, savedAs, ...log };
}

const longPassword = 'A'.repeat(200);
const r1 = await capture({ label: 'bug-long-password', file: `${CORPUS}/one-page.pdf`, password: longPassword });
const qpdfFull = await run(['--json', '--json-key=encrypt', `--password=${longPassword}`, 'input.pdf'], { 'input.pdf': new Uint8Array(await readFile(r1.savedAs)) });
const qpdf127 = await run(['--json', '--json-key=encrypt', `--password=${'A'.repeat(127)}`, 'input.pdf'], { 'input.pdf': new Uint8Array(await readFile(r1.savedAs)) });
console.log('LONG:', JSON.stringify({ ...r1, openWithFull: { exit: qpdfFull.exitCode, stderr: qpdfFull.stderr.trim() }, openWith127: { exit: qpdf127.exitCode, stderr: qpdf127.stderr.trim() } }, null, 2));

const r2 = await capture({ label: 'bug-meta-no-password', file: `${CORPUS}/simple-3p.pdf` });
console.log('META:', JSON.stringify(r2, null, 2));

const r3 = await capture({ label: 'bug-protected-input', file: `${CORPUS}/protected.pdf` });
console.log('PROTECTED:', JSON.stringify(r3, null, 2));

await browser.close();
