import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { run, encrypt } from '@arshad-shah/qpdf-wasm';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-restrict';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const APP = `${BASE}/app/pdf-restrict/`;
const LANDING = `${BASE}/pdf-tools/pdf-restrict/`;

const browser = await chromium.launch();
const results = {};

function attach(page) {
  const log = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => log.pageErrors.push(String(e).slice(0, 500)));
  page.on('requestfailed', (r) => {
    const f = r.failure();
    if (f && !/net::ERR_ABORTED/.test(f.errorText)) log.failedRequests.push(`${r.method()} ${r.url().slice(0, 300)} :: ${f.errorText}`);
  });
  return log;
}

async function runTool({ route = APP, file, password, toggles = {}, label, saveAs, screenshot = false }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const log = attach(page);
  const s = { label, route, file: file ? path.basename(file) : null, password: password ?? '', toggles, ...log };
  try {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    if (file) {
      await page.locator('#wb-pdf-restrict-file').setInputFiles(file);
      await page.waitForSelector('form[data-wb-stage="workspace"]', { timeout: 20000 });
    }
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
    s.error = await page.locator('#wb-error').evaluate((el) => (el.hidden ? '' : el.textContent.trim()));
    s.meta = await page.locator('[data-wb-meta]').evaluate((el) => (el.hidden ? '' : el.textContent.trim()));
    const link = page.locator('[data-wb-actions] a[download]').first();
    s.downloadOffered = (await link.count()) > 0;
    if (s.downloadOffered) {
      s.filename = await link.getAttribute('download');
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      s.savedAs = path.join(OUT, 'downloads', saveAs ?? `${label}.pdf`);
      await download.saveAs(s.savedAs);
    }
    if (screenshot) {
      s.screenshot = path.join(OUT, `${label}.png`);
      await page.screenshot({ path: s.screenshot });
    }
  } catch (e) {
    s.harnessError = String(e).slice(0, 600);
    await page.screenshot({ path: path.join(OUT, `${label}-harness-error.png`) }).catch(() => {});
  }
  await context.close();
  results[label] = s;
  return s;
}

async function qpdfInfo(file, password) {
  const bytes = new Uint8Array(await readFile(file));
  const r = await run(['--json', '--json-key=encrypt', '--json-key=pages', ...(password ? [`--password=${password}`] : []), 'input.pdf'], { 'input.pdf': bytes });
  if (r.exitCode !== 0) return { exit: r.exitCode, stderr: r.stderr.slice(0, 300) };
  const j = JSON.parse(r.stdout);
  return { exit: 0, pages: j.pages.length, encrypted: j.encrypt.encrypted, userPasswordMatched: j.encrypt.userpasswordmatched, capabilities: j.encrypt.capabilities };
}

async function pdfjsOpen(file, password) {
  const bytes = await readFile(file);
  try {
    const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
    const doc = await task.promise;
    const permissions = await doc.getPermissions();
    const out = { ok: true, pages: doc.numPages, permissions: permissions ? [...permissions] : null };
    await task.destroy();
    return out;
  } catch (e) {
    return { ok: false, name: e?.name, message: String(e?.message).slice(0, 200) };
  }
}

// 1. Landing: run without a file (button is visible on the landing hero).
await runTool({ route: LANDING, label: 'landing-no-file', screenshot: true });
results['landing-no-file'].landingError = results['landing-no-file'].error;

// 2. Password output: verify qpdf with the user password.
const pw = await runTool({ file: `${CORPUS}/simple-3p.pdf`, password: 'secret-123', toggles: { allowPrint: true }, label: 'password-verify', saveAs: 'password-verify.pdf' });
if (pw.savedAs) {
  results['password-verify'].qpdfWithPassword = await qpdfInfo(pw.savedAs, 'secret-123');
  results['password-verify'].qpdfNoPassword = await qpdfInfo(pw.savedAs);
  results['password-verify'].pdfjs = await pdfjsOpen(pw.savedAs, 'secret-123');
}

// 3. Unicode password.
const uni = await runTool({ file: `${CORPUS}/one-page.pdf`, password: 'Montréal-étoile', label: 'password-unicode', saveAs: 'password-unicode.pdf' });
if (uni.savedAs) {
  results['password-unicode'].qpdfWithPassword = await qpdfInfo(uni.savedAs, 'Montréal-étoile');
  results['password-unicode'].pdfjsNoPassword = await pdfjsOpen(uni.savedAs);
  results['password-unicode'].pdfjsWithPassword = await pdfjsOpen(uni.savedAs, 'Montréal-étoile');
}

// 4. Over-long password (200 chars).
const longPassword = 'A'.repeat(200);
const long = await runTool({ file: `${CORPUS}/one-page.pdf`, password: longPassword, label: 'password-long-200', saveAs: 'password-long-200.pdf' });
if (long.savedAs) {
  results['password-long-200'].qpdfFull = await qpdfInfo(long.savedAs, longPassword);
  results['password-long-200'].qpdfTruncated127 = await qpdfInfo(long.savedAs, 'A'.repeat(127));
  results['password-long-200'].pdfjsFull = await pdfjsOpen(long.savedAs, longPassword);
  results['password-long-200'].pdfjsTruncated127 = await pdfjsOpen(long.savedAs, 'A'.repeat(127));
}

// 5. Owner-only encrypted input (opens without a password, but is encrypted).
const src = new Uint8Array(await readFile(`${CORPUS}/simple-3p.pdf`));
const ownerOnly = await encrypt(src, { userPassword: '', ownerPassword: 'owner-secret' });
const ownerOnlyPath = path.join(OUT, 'owner-only.pdf');
await writeFile(ownerOnlyPath, ownerOnly.bytes);
const ownerRun = await runTool({ file: ownerOnlyPath, label: 'input-owner-only', screenshot: true });
results['input-owner-only'].qpdfInput = await qpdfInfo(ownerOnlyPath);

// 6. NUL byte in password.
const nul = await runTool({ file: `${CORPUS}/one-page.pdf`, password: 'abc\u0000def', label: 'password-nul', saveAs: 'password-nul.pdf' });

await writeFile(path.join(OUT, 'extra-results.json'), JSON.stringify(results, null, 2));
await browser.close();
console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, {
  error: v.error, meta: v.meta, filename: v.filename,
  qpdfWithPassword: v.qpdfWithPassword ? { exit: v.qpdfWithPassword.exit, caps: v.qpdfWithPassword.capabilities, pages: v.qpdfWithPassword.pages } : undefined,
  qpdfNoPassword: v.qpdfNoPassword ? { exit: v.qpdfNoPassword.exit, stderr: v.qpdfNoPassword.stderr } : undefined,
  qpdfFull: v.qpdfFull ? { exit: v.qpdfFull.exit, stderr: v.qpdfFull.stderr } : undefined,
  qpdfTruncated127: v.qpdfTruncated127 ? { exit: v.qpdfTruncated127.exit, stderr: v.qpdfTruncated127.stderr } : undefined,
  pdfjsNoPassword: v.pdfjsNoPassword, pdfjsWithPassword: v.pdfjsWithPassword, pdfjsFull: v.pdfjsFull, pdfjsTruncated127: v.pdfjsTruncated127,
  consoleErrors: v.consoleErrors, pageErrors: v.pageErrors, failedRequests: v.failedRequests, harnessError: v.harnessError,
}])), null, 2));
