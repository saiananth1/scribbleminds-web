// pdf-bates audit: corpus sweep on both routes, every control that exists,
// invalid/extreme prefix input, console/network capture, download reopen +
// sequential-code verification, layout overflow at desktop and mobile.
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-bates');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads');
await mkdir(SHOTS, { recursive: true });
await mkdir(DL, { recursive: true });

const ROUTES = { app: '/app/pdf-bates/', landing: '/pdf-tools/pdf-bates/' };
const PDF_CORPUS = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf',
  'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
const EXPECTED_REJECT = new Set(['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf']);

const report = [];
const findings = [];
const consoleLog = [];
function record(caseName, route, file, expected, actual, extra = {}) {
  const ok = Array.isArray(expected) ? expected.includes(actual) : actual === expected;
  report.push({ case: caseName, route, file, expected, actual, ok, ...extra });
  if (!ok) console.log(`FAIL [${caseName}] ${route} ${file ?? ''}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
  return ok;
}
function bug(title, severity, detail) { findings.push({ title, severity, ...detail }); }

// ---------- PDF helpers ----------
const sanitize = (v) => String(v || 'DOC').replace(/[^\x20-\x7e]/g, ' ');

function mul(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

async function verifyBates({ inputFile, outputFile, rawPrefix, label, password }) {
  const expectedBase = sanitize(rawPrefix);
  const problems = [];
  const pagesSeen = [];
  const inputBytes = await readFile(inputFile);
  const outputBytes = await readFile(outputFile);
  let inPages = null;
  try {
    const inDoc = await PDFDocument.load(inputBytes, { ignoreEncryption: true, updateMetadata: false });
    inPages = inDoc.getPageCount();
  } catch { /* input invalid, handled by caller */ }
  let outDoc = null;
  try {
    outDoc = await PDFDocument.load(outputBytes, { ignoreEncryption: true, updateMetadata: false });
  } catch (e) {
    problems.push(`output not loadable: ${e.message}`);
  }
  let encryptedOut = false;
  if (outDoc) {
    encryptedOut = outDoc.isEncrypted;
    if (inPages !== null && outDoc.getPageCount() !== inPages) problems.push(`page count ${outDoc.getPageCount()} != input ${inPages}`);
  }
  const task = getDocument({ data: new Uint8Array(outputBytes), password, useSystemFonts: true });
  try {
    const doc = await task.promise;
    if (inPages !== null && doc.numPages !== inPages) problems.push(`pdfjs page count ${doc.numPages} != ${inPages}`);
    for (let i = 1; i <= doc.numPages; i += 1) {
      const expected = `${expectedBase}-${String(i).padStart(5, '0')}`;
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.filter((it) => 'str' in it).map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], h: it.height, transform: it.transform }));
      const codeIdx = items.findIndex((it) => /-\d{5}$/.test(it.str));
      if (codeIdx < 0) {
        problems.push(`page ${i}: no "-NNNNN" code found (${items.map(it => it.str).filter(s => s.trim()).slice(0, 4).join('|')})`);
        pagesSeen.push({ page: i, expected, found: items.map((it) => it.str).filter(Boolean).slice(0, 4) });
        continue;
      }
      const codeItem = items[codeIdx];
      let from = codeIdx; let to = codeIdx;
      while (from > 0 && Math.abs(items[from - 1].y - codeItem.y) < 0.6 && codeItem.x - (items[from - 1].x) < 400) from -= 1;
      while (to < items.length - 1 && Math.abs(items[to + 1].y - codeItem.y) < 0.6 && items[to + 1].x - items[to].x < 400) to += 1;
      const run = items.slice(from, to + 1).sort((a, b) => a.x - b.x).map((it) => it.str).join('');
      const norm = (s) => s.replace(/\s+/g, ' ').trim();
      const suffix = /-(\d{5})$/.exec(codeItem.str)?.[1];
      if (suffix !== String(i).padStart(5, '0')) problems.push(`page ${i}: code suffix ${suffix} != ${String(i).padStart(5, '0')}`);
      if (norm(run) !== norm(expected)) problems.push(`page ${i}: expected "${norm(expected)}" found "${norm(run)}"`);
      const c = mul(vp.transform, codeItem.transform);
      const size = codeItem.h;
      pagesSeen.push({ page: i, rotate: page.rotate, text: run, suffix, x: +c[4].toFixed(2), y: +c[5].toFixed(2), size: +size.toFixed(2), pageW: +vp.width.toFixed(1), pageH: +vp.height.toFixed(1) });
      if (c[4] < -1 || c[4] > vp.width + 1 || c[5] < -1 || c[5] > vp.height + size + 1) {
        problems.push(`page ${i}: "${expected}" outside page bounds at (${c[4].toFixed(1)},${c[5].toFixed(1)}) page ${vp.width.toFixed(0)}x${vp.height.toFixed(0)}`);
      }
    }
  } catch (e) {
    problems.push(`reopen failed: ${e.message}`);
  } finally {
    await task.destroy();
  }
  const ok = problems.length === 0;
  record('verify-bates', label, inputFile.split('/').pop(), 'ok', ok ? 'ok' : problems.slice(0, 5), { problems, pages: pagesSeen, encryptedOut });
  return { ok, problems, encryptedOut };
}

// ---------- Browser helpers ----------
const browser = await chromium.launch();
function attachLogs(page) {
  const logs = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => logs.pageErrors.push(e.message));
  page.on('requestfailed', (r) => logs.requestFailed.push(`${r.url()} ${r.failure()?.errorText}`));
  return logs;
}
async function openPage(route, viewport = { width: 1440, height: 1000 }) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = attachLogs(page);
  await page.goto(BASE + ROUTES[route], { waitUntil: 'networkidle' });
  return { page, logs };
}
function flushLogs(caseName, route, logs) {
  const bad = logs.consoleErrors.length + logs.pageErrors.length + logs.requestFailed.length;
  if (bad) consoleLog.push({ case: caseName, route, ...logs });
  return bad;
}
const upload = (page, file) => page.locator('input[type=file][data-wb-file]').setInputFiles(path.join(CORPUS, file));
async function waitForPreview(page, timeout = 60000) {
  await page.waitForFunction(() => document.querySelectorAll('[data-wb-preview] .preview-paper').length > 0, null, { timeout }).catch(() => {});
  await page.waitForTimeout(200);
}
const errorText = (page) => page.locator('[data-wb-error]').innerText().catch(() => '');
const statusText = (page) => page.locator('[data-wb-status]').innerText().catch(() => '');
const metaText = (page) => page.locator('[data-wb-meta]').innerText().catch(() => '');
const downloadLink = (page) => page.locator('[data-wb-actions] a[download]').first();
async function runAndWait(page, timeout = 120000) {
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const errShown = Boolean(err && !err.hidden && err.textContent.trim());
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return errShown || Boolean(dl);
  }, null, { timeout });
  await page.waitForTimeout(120);
}
async function saveDownload(page, dest) {
  const link = downloadLink(page);
  if (!(await link.count())) return null;
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  await download.saveAs(dest);
  return { dest, suggested: download.suggestedFilename() };
}
async function previewCodes(page) {
  return page.evaluate(() => {
    const papers = [...document.querySelectorAll('[data-wb-preview] .preview-paper')];
    return papers.map((p) => p.querySelector('[data-bates-stamp-preview]')?.textContent ?? null);
  });
}
async function previewPlaceholder(page) {
  return page.locator('[data-wb-preview]').innerText().catch(() => '');
}

// ---------- A. Corpus sweep on both routes ----------
for (const route of ['app', 'landing']) {
  for (const file of PDF_CORPUS) {
    const { page, logs } = await openPage(route);
    try {
      await upload(page, file);
      await waitForPreview(page, file === 'sixty-pages.pdf' ? 90000 : 45000);
      const papers = await page.locator('[data-wb-preview] .preview-paper').count();
      const placeholder = papers ? '' : (await previewPlaceholder(page)).trim().slice(0, 160);
      await runAndWait(page, file === 'sixty-pages.pdf' ? 180000 : 90000);
      const err = (await errorText(page)).trim();
      const hasDl = (await downloadLink(page).count()) > 0;
      const meta = (await metaText(page)).trim();
      if (EXPECTED_REJECT.has(file)) {
        record('corpus-reject', route, file, 'error shown', err ? 'error shown' : hasDl ? 'download produced' : 'silent', { err, papers, hasDl, placeholder });
        record('corpus-reject-no-download', route, file, false, hasDl);
      } else if (file === 'protected.pdf') {
        record('corpus-protected', route, file, ['error shown', 'download produced'], err ? 'error shown' : hasDl ? 'download produced' : 'silent', { err, papers, hasDl, meta, placeholder });
        if (hasDl) {
          const dest = path.join(DL, `${route}-protected-stamped.pdf`);
          const saved = await saveDownload(page, dest);
          if (saved) {
            const v = await verifyBates({ inputFile: path.join(CORPUS, file), outputFile: dest, rawPrefix: 'DOC', label: `${route}-protected` });
            record('corpus-protected-download-readable', route, file, 'readable', v.ok ? 'readable' : 'not verifiable', { problems: v.problems, encryptedOut: v.encryptedOut });
          }
        }
      } else {
        record('corpus-open', route, file, 'preview pages', papers > 0 ? 'preview pages' : `none (${placeholder})`, { papers });
        record('corpus-run', route, file, 'result', err ? `error: ${err}` : hasDl ? 'result' : 'nothing', { err, meta });
        record('corpus-meta', route, file, 'mentions page count', /\d+ pages? updated/.test(meta) ? 'mentions page count' : meta || 'no meta', { meta });
        if (hasDl) {
          const dest = path.join(DL, `${route}-${file.replace(/\.pdf$/, '')}-bates.pdf`);
          const saved = await saveDownload(page, dest);
          record('corpus-download', route, file, 'download', saved ? 'download' : 'missing', { suggested: saved?.suggested });
          if (saved) await verifyBates({ inputFile: path.join(CORPUS, file), outputFile: dest, rawPrefix: 'DOC', label: `${route}-corpus-${file}` });
        }
      }
    } finally {
      flushLogs(`corpus-${file}`, route, logs);
      await page.close();
    }
  }
}

// ---------- B. Control inventory ----------
for (const route of ['app', 'landing']) {
  const { page, logs } = await openPage(route);
  try {
    const fields = await page.evaluate(() => [...document.querySelectorAll('form[data-workbench-tool] [data-wb-field], form[data-workbench-tool] input, form[data-workbench-tool] select, form[data-workbench-tool] textarea')]
      .map((el) => ({ tag: el.tagName, type: el.getAttribute('type'), name: el.getAttribute('name'), id: el.id })));
    const names = fields.map((f) => f.name).filter(Boolean);
    const fileInputs = fields.filter((f) => f.type === 'file').length;
    record('control-inventory', route, null, 'text', names.join(','), { fields });
    record('control-inventory-file', route, null, 1, fileInputs);
  } finally {
    flushLogs('control-inventory', route, logs);
    await page.close();
  }
}

// ---------- C. Prefix controls (app route) ----------
const PREFIX_CASES = [
  { label: 'default', value: undefined },
  { label: 'custom-EXH', value: 'EXH' },
  { label: 'empty-falls-back', value: '' },
  { label: 'spaces-only', value: '   ' },
  { label: 'max-32', value: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ123456' },
  { label: 'over-64', value: 'A'.repeat(64) },
  { label: 'unicode', value: 'EXH-日本語' },
  { label: 'special-chars', value: `<>&"'` },
  { label: 'hyphen', value: 'DOC-' },
  { label: 'page-range-like', value: '1-3' },
  { label: 'negative-like', value: '-1' },
  { label: 'huge-digits', value: '9'.repeat(40) },
  { label: 'leading-zero', value: '007' },
];
for (const { label, value } of PREFIX_CASES) {
  const { page, logs } = await openPage('app');
  try {
    await upload(page, 'simple-3p.pdf');
    await waitForPreview(page);
    if (value !== undefined) {
      await page.locator('input[name=text]').fill(value);
      await page.waitForTimeout(300);
    }
    const inputValue = await page.locator('input[name=text]').inputValue();
    const expectedCodes = [1, 2, 3].map((n) => `${sanitize(inputValue)}-${String(n).padStart(5, '0')}`);
    const preview = (await previewCodes(page)).slice(0, 3);
    record('prefix-preview', `app-${label}`, 'simple-3p.pdf', expectedCodes.join(','), preview.join(','), { inputValue, length: inputValue.length });
    await runAndWait(page);
    const err = (await errorText(page)).trim();
    const meta = (await metaText(page)).trim();
    record('prefix-run', `app-${label}`, 'simple-3p.pdf', 'result', err ? `error: ${err}` : (await downloadLink(page).count()) ? 'result' : 'nothing', { meta });
    record('prefix-meta', `app-${label}`, 'simple-3p.pdf', '3 pages updated', meta, { meta });
    if (!err) {
      const dest = path.join(DL, `prefix-${label}.pdf`);
      const saved = await saveDownload(page, dest);
      record('prefix-download', `app-${label}`, 'simple-3p.pdf', 'download', saved ? 'download' : 'missing');
      if (saved) await verifyBates({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, rawPrefix: inputValue, label: `prefix-${label}` });
    }
    if (label === 'default') await page.screenshot({ path: path.join(SHOTS, 'app-default-result-desktop.png'), fullPage: true });
  } finally {
    flushLogs(`prefix-${label}`, 'app', logs);
    await page.close();
  }
}

// ---------- D. Landing route prefix sanity ----------
for (const { label, value } of [{ label: 'unicode', value: 'EXH-日本語' }, { label: 'empty', value: '' }]) {
  const { page, logs } = await openPage('landing');
  try {
    await upload(page, 'simple-3p.pdf');
    await waitForPreview(page);
    await page.locator('input[name=text]').fill(value);
    await page.waitForTimeout(300);
    const inputValue = await page.locator('input[name=text]').inputValue();
    const expectedCodes = [1, 2, 3].map((n) => `${sanitize(inputValue)}-${String(n).padStart(5, '0')}`);
    const preview = (await previewCodes(page)).slice(0, 3);
    record('landing-prefix-preview', `landing-${label}`, 'simple-3p.pdf', expectedCodes.join(','), preview.join(','));
    await runAndWait(page);
    const err = (await errorText(page)).trim();
    record('landing-prefix-run', `landing-${label}`, 'simple-3p.pdf', 'result', err ? `error: ${err}` : (await downloadLink(page).count()) ? 'result' : 'nothing');
    if (!err) {
      const dest = path.join(DL, `landing-prefix-${label}.pdf`);
      const saved = await saveDownload(page, dest);
      if (saved) await verifyBates({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, rawPrefix: inputValue, label: `landing-prefix-${label}` });
    }
  } finally {
    flushLogs(`landing-prefix-${label}`, 'landing', logs);
    await page.close();
  }
}

// ---------- E. Wide / tall page stamp bounds (mixed-sizes, rotated) ----------
for (const file of ['mixed-sizes.pdf', 'rotated.pdf', 'one-page.pdf']) {
  const { page, logs } = await openPage('app');
  try {
    await upload(page, file);
    await waitForPreview(page);
    await page.locator('input[name=text]').fill('EXHIBIT-LONG-PREFIX-1234567890');
    await page.waitForTimeout(300);
    const inputValue = await page.locator('input[name=text]').inputValue();
    await runAndWait(page);
    const err = (await errorText(page)).trim();
    record('longprefix-run', `app-${file}`, file, 'result', err ? `error: ${err}` : 'result');
    if (!err) {
      const dest = path.join(DL, `longprefix-${file}`);
      const saved = await saveDownload(page, dest);
      if (saved) await verifyBates({ inputFile: path.join(CORPUS, file), outputFile: dest, rawPrefix: inputValue, label: `longprefix-${file}` });
    }
    if (file === 'rotated.pdf') await page.screenshot({ path: path.join(SHOTS, 'app-rotated-longprefix.png'), fullPage: true });
  } finally {
    flushLogs(`longprefix-${file}`, 'app', logs);
    await page.close();
  }
}

// ---------- E2. Encrypted input with a known password ----------
{
  const fixture = path.join(OUT, 'encrypted-simple-3p.pdf');
  for (const route of ['app', 'landing']) {
    const { page, logs } = await openPage(route);
    try {
      await page.locator('input[type=file][data-wb-file]').setInputFiles(fixture);
      await waitForPreview(page);
      await runAndWait(page);
      const err = (await errorText(page)).trim();
      const hasDl = (await downloadLink(page).count()) > 0;
      record('known-password-run', route, 'encrypted-simple-3p.pdf', ['error shown', 'download produced'], err ? 'error shown' : hasDl ? 'download produced' : 'silent', { err });
      if (hasDl) {
        const dest = path.join(DL, `${route}-encrypted-simple-stamped.pdf`);
        const saved = await saveDownload(page, dest);
        if (saved) {
          // Without the password the result must be refused, with it the stamp must be readable.
          const noPass = await verifyBates({ inputFile: path.join(OUT, 'encrypted-simple-3p.pdf'), outputFile: dest, rawPrefix: 'DOC', label: `${route}-encrypted-nopass` });
          record('known-password-output-encrypted', route, 'encrypted-simple-3p.pdf', true, noPass.encryptedOut);
          const withPass = await verifyBates({ inputFile: path.join(OUT, 'encrypted-simple-3p.pdf'), outputFile: dest, rawPrefix: 'DOC', label: `${route}-encrypted-withpass`, password: 'audit-pass' });
          record('known-password-stamp-readable', route, 'encrypted-simple-3p.pdf', 'ok', withPass.ok ? 'ok' : withPass.problems.slice(0, 4));
        }
      }
    } finally {
      flushLogs('known-password', route, logs);
      await page.close();
    }
  }
}

// ---------- F. Layout overflow at desktop + mobile ----------
async function measureOverflow(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const doc = document.scrollingElement;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (r.right > vw + 1 || r.left < -1) {
        let p = el.parentElement; let inScroller = false;
        while (p && p !== document.body) {
          const s = getComputedStyle(p);
          if ((s.overflowX === 'auto' || s.overflowX === 'scroll' || s.overflowX === 'hidden') && p.scrollWidth > p.clientWidth) { inScroller = true; break; }
          p = p.parentElement;
        }
        if (!inScroller) offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 90), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 40) });
      }
    }
    return { vw, scrollWidth: doc.scrollWidth, hasHScroll: doc.scrollWidth > vw + 1, offenders: offenders.slice(0, 12) };
  });
}
for (const route of ['app', 'landing']) {
  for (const [vpName, viewport] of Object.entries({ desktop: { width: 1440, height: 1000 }, mobile: { width: 390, height: 844 } })) {
    const { page, logs } = await openPage(route, viewport);
    try {
      const empty = await measureOverflow(page);
      record('layout-empty', `${route}-${vpName}`, null, 'no h-scroll', empty.hasHScroll ? 'h-scroll' : 'no h-scroll', empty);
      await upload(page, 'simple-3p.pdf');
      await waitForPreview(page);
      await runAndWait(page);
      const withResult = await measureOverflow(page);
      record('layout-result', `${route}-${vpName}`, 'simple-3p.pdf', 'no h-scroll', withResult.hasHScroll ? 'h-scroll' : 'no h-scroll', withResult);
      await page.screenshot({ path: path.join(SHOTS, `layout-${route}-${vpName}.png`), fullPage: true });
    } finally {
      flushLogs(`layout-${route}-${vpName}`, route, logs);
      await page.close();
    }
  }
}

// ---------- G. Reset ----------
{
  const { page, logs } = await openPage('app');
  try {
    await upload(page, 'simple-3p.pdf');
    await waitForPreview(page);
    await page.locator('input[name=text]').fill('CASE');
    await runAndWait(page);
    await page.locator('[data-app-reset]').click();
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => ({
      prefix: document.querySelector('input[name=text]')?.value,
      files: document.querySelectorAll('[data-wb-actions] a[download]').length,
      stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
      papers: document.querySelectorAll('[data-wb-preview] .preview-paper').length,
    }));
    record('reset', 'app', 'simple-3p.pdf', 'prefix:DOC files:0 stage:app-empty papers:0',
      `prefix:${state.prefix} files:${state.files} stage:${state.stage} papers:${state.papers}`, state);
  } finally {
    flushLogs('reset', 'app', logs);
    await page.close();
  }
}

await browser.close();
const failed = report.filter((r) => !r.ok);
await writeFile(path.join(OUT, 'audit-report.json'), JSON.stringify({ failed, consoleLog, findings, all: report }, null, 1));
console.log(`\nCASES ${report.length} FAILED ${failed.length}`);
if (consoleLog.length) console.log('CONSOLE/NETWORK LOGS', JSON.stringify(consoleLog, null, 1));
if (findings.length) console.log('FINDINGS', JSON.stringify(findings, null, 1));
