import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { run } from '@arshad-shah/qpdf-wasm';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-restrict';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const APP = `${BASE}/app/pdf-restrict/`;
const LANDING = `${BASE}/pdf-tools/pdf-restrict/`;
const DESKTOP = { width: 1440, height: 1000 };
const MOBILE = { width: 390, height: 844 };

await mkdir(path.join(OUT, 'downloads'), { recursive: true });
const downloadsDir = path.join(OUT, 'downloads');

const browser = await chromium.launch();
const results = [];

function attach(page) {
  const log = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => log.pageErrors.push(String(e).slice(0, 500)));
  page.on('requestfailed', (r) => {
    const failure = r.failure();
    if (failure && !/net::ERR_ABORTED/.test(failure.errorText)) log.failedRequests.push(`${r.method()} ${r.url().slice(0, 300)} :: ${failure.errorText}`);
  });
  return log;
}

async function open(route, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const log = attach(page);
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  return { context, page, log };
}

const ctl = {
  file: '#wb-pdf-restrict-file',
  password: '#wb-pdf-restrict-password',
  allowPrint: '#wb-pdf-restrict-allowPrint',
  allowModify: '#wb-pdf-restrict-allowModify',
  allowCopy: '#wb-pdf-restrict-allowCopy',
  run: '[data-wb-run]',
  error: '#wb-error',
  status: '[data-wb-status]',
  meta: '[data-wb-meta]',
  actions: '[data-wb-actions]',
};

async function runTool({ route = APP, viewport = DESKTOP, file, password, toggles = {}, label, saveAs, screenshot = false }) {
  const { context, page, log } = await open(route, viewport);
  const scenario = { label, route, viewport: `${viewport.width}x${viewport.height}`, file: file ? path.basename(file) : null, password: password ?? '', toggles, ...log };
  try {
    if (file) {
      await page.locator(ctl.file).setInputFiles(file);
      await page.waitForSelector('form[data-wb-stage="workspace"]', { timeout: 20000 });
    }
    for (const [key, value] of Object.entries(toggles)) {
      const box = page.locator(ctl[key]);
      if (value) await box.check(); else await box.uncheck();
    }
    if (password !== undefined) await page.locator(ctl.password).fill(password);
    await page.locator(ctl.run).click();

    await page.waitForFunction(() => {
      const err = document.querySelector('#wb-error');
      const dl = document.querySelector('[data-wb-actions] a[download]');
      return (err && !err.hidden && err.textContent.trim()) || dl;
    }, null, { timeout: 60000 });

    scenario.error = await page.locator(ctl.error).evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
    scenario.status = (await page.locator(ctl.status).textContent().catch(() => '') ?? '').trim();
    scenario.meta = await page.locator(ctl.meta).evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
    const link = page.locator('[data-wb-actions] a[download]').first();
    scenario.downloadOffered = (await link.count()) > 0;
    if (scenario.downloadOffered) {
      scenario.filename = await link.getAttribute('download');
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), link.click()]);
      const dest = path.join(downloadsDir, saveAs ?? `${label}.pdf`);
      await download.saveAs(dest);
      scenario.savedAs = dest;
    }
    if (screenshot) {
      scenario.screenshot = path.join(OUT, `${label}.png`);
      await page.screenshot({ path: scenario.screenshot, fullPage: false });
    }
  } catch (e) {
    scenario.harnessError = String(e).slice(0, 800);
    const shot = path.join(OUT, `${label}-harness-error.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    scenario.screenshot = shot;
  } finally {
    results.push(scenario);
    await context.close();
  }
  return scenario;
}

async function qpdfEncryption(file) {
  const bytes = new Uint8Array(await readFile(file));
  const r = await run(['--json', '--json-key=encrypt', '--json-key=pages', 'input.pdf'], { 'input.pdf': bytes });
  if (r.exitCode !== 0) return { exit: r.exitCode, stderr: r.stderr.slice(0, 300) };
  const j = JSON.parse(r.stdout);
  return {
    exit: 0,
    pages: j.pages.length,
    encrypted: j.encrypt.encrypted,
    userPasswordMatched: j.encrypt.userpasswordmatched,
    capabilities: j.encrypt.capabilities,
    bits: j.encrypt.parameters?.bits,
    method: j.encrypt.parameters?.method,
  };
}

async function pdfjsOpen(file, password) {
  const bytes = await readFile(file);
  try {
    const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true, stopAtErrors: false });
    const doc = await task.promise;
    const out = { ok: true, pages: doc.numPages, permissions: doc.getPermissions() ? Array.from(doc.getPermissions()) : null };
    await task.destroy();
    return out;
  } catch (e) {
    return { ok: false, name: e?.name, message: String(e?.message).slice(0, 200) };
  }
}

// Warm up the dev server.
try { await fetch(LANDING); await fetch(APP); } catch {}

// ---------- A. corpus ----------
const corpus = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
for (const name of corpus) {
  const s = await runTool({ file: `${CORPUS}/${name}`, label: `corpus-${name.replace(/\.pdf$/, '')}`, saveAs: `corpus-${name}` });
  if (s.savedAs) {
    s.output = await qpdfEncryption(s.savedAs);
    s.pdfjsNoPassword = await pdfjsOpen(s.savedAs);
  }
  console.log(`[corpus] ${name}: ${s.error ? `ERROR ${s.error}` : `download ${s.filename}`} ${s.output ? JSON.stringify(s.output.capabilities) : ''}`);
}

// ---------- B. toggle matrix (simple-3p) ----------
const matrix = [];
for (const allowPrint of [false, true]) for (const allowModify of [false, true]) for (const allowCopy of [false, true]) {
  const key = `matrix-p${+allowPrint}-m${+allowModify}-c${+allowCopy}`;
  const s = await runTool({ file: `${CORPUS}/simple-3p.pdf`, toggles: { allowPrint, allowModify, allowCopy }, label: key, saveAs: `${key}.pdf` });
  if (s.savedAs) {
    s.output = await qpdfEncryption(s.savedAs);
    s.pdfjsNoPassword = await pdfjsOpen(s.savedAs);
    const caps = s.output.capabilities ?? {};
    s.expected = {
      print: allowPrint, extract: allowCopy, modify: allowModify,
      annotate: allowModify, form: allowModify, assemble: allowModify, modifyOther: allowModify,
    };
    s.actual = {
      print: caps.printhigh, extract: caps.extract, modify: caps.modify,
      annotate: caps.modifyannotations, form: caps.modifyforms, assemble: caps.modifyassembly, modifyOther: caps.modifyother,
    };
    s.match = Object.entries(s.expected).every(([k, v]) => Boolean(s.actual[k]) === v);
  }
  matrix.push(s);
  console.log(`[matrix] ${key}: ${s.error ? `ERROR ${s.error}` : s.filename} match=${s.match}`);
}

// ---------- C. password behaviour ----------
const pw = await runTool({ file: `${CORPUS}/simple-3p.pdf`, password: 'secret-123', toggles: { allowPrint: true }, label: 'password-set', saveAs: 'password-set.pdf' });
if (pw.savedAs) {
  pw.output = await qpdfEncryption(pw.savedAs);
  pw.pdfjsNoPassword = await pdfjsOpen(pw.savedAs);
  pw.pdfjsWithPassword = await pdfjsOpen(pw.savedAs, 'secret-123');
  pw.pdfjsWrongPassword = await pdfjsOpen(pw.savedAs, 'wrong-password');
}
console.log(`[password] set: ${pw.error || pw.filename} noPw=${JSON.stringify(pw.pdfjsNoPassword)} withPw=${JSON.stringify(pw.pdfjsWithPassword)}`);

// ---------- D. invalid input ----------
const noFile = await runTool({ label: 'invalid-no-file', screenshot: true });
console.log(`[invalid] no file: ${noFile.error}`);
const extraInvalid = ['protected.pdf'];
for (const name of extraInvalid) {
  const s = await runTool({ file: `${CORPUS}/${name}`, label: `invalid-${name.replace(/\.pdf$/, '')}`, screenshot: true });
  console.log(`[invalid] ${name}: ${s.error} download=${s.downloadOffered}`);
}

// ---------- E. layout ----------
const layout = [];
for (const [label, route] of [['landing', LANDING], ['app', APP]]) {
  for (const [vpName, viewport] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
    const { context, page, log } = await open(route, viewport);
    const dims = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth }));
    const shot = path.join(OUT, `layout-${label}-${vpName}.png`);
    await page.screenshot({ path: shot, fullPage: false });
    layout.push({ label: `${label}-${vpName}`, route, viewport: `${viewport.width}x${viewport.height}`, dims, overflow: dims.scrollWidth > dims.innerWidth, screenshot: shot, ...log });
    console.log(`[layout] ${label} ${vpName}: scrollWidth=${dims.scrollWidth} innerWidth=${dims.innerWidth} overflow=${dims.scrollWidth > dims.innerWidth}`);
    await context.close();
  }
}

// Layout after upload + result on mobile and desktop.
for (const [vpName, viewport] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
  const { context, page, log } = await open(APP, viewport);
  await page.locator(ctl.file).setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForSelector('form[data-wb-stage="workspace"]', { timeout: 20000 });
  await page.locator(ctl.allowPrint).check();
  await page.locator(ctl.run).click();
  await page.waitForSelector('[data-wb-actions] a[download]', { timeout: 60000 });
  const dims = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth }));
  const shot = path.join(OUT, `layout-result-${vpName}.png`);
  await page.screenshot({ path: shot, fullPage: false });
  layout.push({ label: `result-${vpName}`, route: APP, viewport: `${viewport.width}x${viewport.height}`, dims, overflow: dims.scrollWidth > dims.innerWidth, screenshot: shot, ...log });
  console.log(`[layout-result] ${vpName}: scrollWidth=${dims.scrollWidth} innerWidth=${dims.innerWidth} overflow=${dims.scrollWidth > dims.innerWidth}`);
  await context.close();
}

// Landing functional run (if the landing exposes the same form).
const landingRun = await runTool({ route: LANDING, file: `${CORPUS}/one-page.pdf`, label: 'landing-run', saveAs: 'landing-one-page.pdf' });
console.log(`[landing-run] ${landingRun.error || landingRun.filename}`);

await writeFile(path.join(OUT, 'audit-results.json'), JSON.stringify({ corpus: results.filter((r) => r.label.startsWith('corpus-')), matrix, password: pw, invalid: results.filter((r) => r.label.startsWith('invalid-')), layout, landingRun }, null, 2));
await browser.close();
console.log('DONE');
