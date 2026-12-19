// Fresh pdf-add-date audit: corpus sweep, Date label controls, invalid input,
// console/network capture, download re-open verification, layout at both viewports.
// Run: node .scratch/pdf-audit/pdf-add-date/audit-fresh.mjs
// Optional: SECTIONS=corpus,landing,controls,invalid,layout,timezone
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-add-date');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads-fresh');
const SECTIONS = new Set((process.env.SECTIONS ?? 'corpus,landing,controls,invalid,layout,timezone').split(','));
await mkdir(SHOTS, { recursive: true });
await mkdir(DL, { recursive: true });

const ROUTES = { app: '/app/pdf-add-date/', landing: '/pdf-tools/pdf-add-date/' };
const PDF_CORPUS = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf',
  'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
const REJECT = new Set(['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf']);

const report = [];
const consoleLog = [];
function record(name, route, file, expected, actual, extra = {}) {
  const ok = Array.isArray(expected) ? expected.includes(actual) : actual === expected;
  report.push({ case: name, route, file, expected, actual, ok, ...extra });
  if (!ok) console.log(`FAIL [${name}] ${route} ${file ?? ''}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
  return ok;
}
function note(name, route, file, actual, extra = {}) {
  report.push({ case: name, route, file, expected: null, actual, ok: true, note: true, ...extra });
  console.log(`NOTE [${name}] ${route} ${file ?? ''}: ${JSON.stringify(actual)}`);
}
const todayIso = () => new Date().toISOString().slice(0, 10);
const sanitize = (v) => String(v || '').replace(/[^\x20-\x7e]/g, ' ');

// ---------------- PDF verification ----------------
function mul(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
async function pdfjsOpen(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, ...(password ? { password } : {}) });
  return { task, doc: await task.promise };
}
async function pageTexts(bytes, password) {
  const { task, doc } = await pdfjsOpen(bytes, password);
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.filter((it) => 'str' in it));
    }
    return pages;
  } finally { await task.destroy(); }
}

async function verifyDownload({ caseName, route, inputFile, outputFile, label, password, skipContent = false }) {
  const problems = [];
  const perPage = [];
  let expectedPages = 0;
  let pageCountOk = false;
  let formFields = null;
  let inputDoc = null;
  let outputDoc = null;
  try {
    inputDoc = await PDFDocument.load(await readFile(inputFile), { ignoreEncryption: true, updateMetadata: false });
  } catch (e) { problems.push(`input pdf-lib load failed: ${String(e.message).slice(0, 120)}`); }
  try {
    outputDoc = await PDFDocument.load(await readFile(outputFile), { ignoreEncryption: true, updateMetadata: false });
  } catch (e) { problems.push(`output pdf-lib load failed: ${String(e.message).slice(0, 160)}`); }
  if (inputDoc && outputDoc) {
    expectedPages = inputDoc.getPageCount();
    pageCountOk = expectedPages === outputDoc.getPageCount();
    if (!pageCountOk) problems.push(`page count ${outputDoc.getPageCount()} != ${expectedPages}`);
    if (path.basename(inputFile) === 'acroform.pdf') {
      formFields = { input: inputDoc.getForm().getFields().length, output: outputDoc.getForm().getFields().length };
      if (formFields.input !== formFields.output) problems.push(`form fields ${formFields.output} != ${formFields.input}`);
    }
  }
  // pdfjs text presence + position
  const metricsDoc = await PDFDocument.create();
  const font = await metricsDoc.embedFont(StandardFonts.HelveticaBold);
  const units = font.widthOfTextAtSize(label, 1);
  let stampedPages = 0;
  try {
    const { task, doc } = await pdfjsOpen(await readFile(outputFile), password);
    try {
      for (let i = 1; i <= doc.numPages; i += 1) {
        const page = await doc.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const W = vp.width;
        const H = vp.height;
        const inset = Math.min(20, W * 0.1);
        const size = Math.min(10, (W - 2 * inset) / Math.max(units, 0.001), H * 0.15);
        const len = units * size;
        const ex = Math.max(inset, Math.min(W - 120, W - inset - len));
        const ey = Math.min(28, H * 0.3);
        const content = await page.getTextContent();
        const items = content.items.filter((it) => 'str' in it);
        const exact = items.filter((it) => it.str === label);
        if (!exact.length) {
          const joined = items.map((it) => it.str).join('');
          const norm = (v) => v.replace(/\s+/g, ' ').trim();
          if (label.trim() && (joined.includes(label) || norm(joined).includes(norm(label)))) {
            perPage.push({ page: i, found: true, split: true });
            stampedPages += 1;
          } else {
            problems.push(`p${i}: label ${JSON.stringify(label)} missing`);
            perPage.push({ page: i, found: false });
          }
          continue;
        }
        const cand = exact.map((it) => ({ it, c: mul(vp.transform, it.transform) }))
          .sort((a, b) => Math.hypot(a.c[4] - ex, a.c[5] - ey) - Math.hypot(b.c[4] - ex, b.c[5] - ey))[0];
        const c = cand.c;
        perPage.push({ page: i, rotate: page.rotate, found: true, x: +c[4].toFixed(2), y: +c[5].toFixed(2), ex: +ex.toFixed(2), ey: +ey.toFixed(2), size: +size.toFixed(2) });
        if (Math.hypot(c[4] - ex, c[5] - ey) > 1.5) problems.push(`p${i}: stamp at (${c[4].toFixed(1)},${c[5].toFixed(1)}) expected (${ex.toFixed(1)},${ey.toFixed(1)})`);
        if (Math.abs(c[1]) > 0.1 || Math.abs(c[2]) > 0.1 || Math.abs(c[0] - size) > 0.35 || Math.abs(c[3] + size) > 0.35) {
          problems.push(`p${i}: stamp matrix not upright/sized (${c[0].toFixed(2)},${c[1].toFixed(2)},${c[2].toFixed(2)},${c[3].toFixed(2)}) size ${size.toFixed(2)}`);
        }
        if (c[4] < -0.5 || c[4] + cand.it.width > W + 0.5 || c[5] - size * 0.8 < -0.5 || c[5] + size * 0.2 > H + 0.5) {
          problems.push(`p${i}: stamp outside page bounds`);
        }
        stampedPages += 1;
      }
    } finally { await task.destroy(); }
  } catch (e) {
    problems.push(`pdfjs open failed: ${e?.name ?? ''} ${String(e?.message ?? e).slice(0, 140)}`);
  }
  // content preserved
  if (!skipContent && expectedPages) {
    try {
      const before = await pageTexts(await readFile(inputFile));
      const after = await pageTexts(await readFile(outputFile));
      for (let i = 0; i < Math.min(before.length, after.length); i += 1) {
        const afterSet = new Set(after[i].map((it) => it.str));
        const missing = before[i].filter((it) => it.str.trim() && !afterSet.has(it.str)).map((it) => it.str);
        if (missing.length) problems.push(`p${i + 1}: original text lost ${JSON.stringify(missing.slice(0, 3))}`);
      }
    } catch (e) { problems.push(`content compare failed: ${String(e.message).slice(0, 120)}`); }
  }
  const ok = pageCountOk && problems.length === 0;
  record('verify-download', route, path.basename(inputFile), 'ok', ok ? 'ok' : problems.slice(0, 4), {
    output: path.basename(outputFile), label, pageCountOk, stampedPages, expectedPages, formFields, problems, perPage,
  });
  return ok;
}

// ---------------- Browser helpers ----------------
const browser = await chromium.launch();
function attachLogs(page) {
  const logs = { consoleErrors: [], pageErrors: [], requestFailed: [], badResponses: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => logs.pageErrors.push(e.message));
  page.on('requestfailed', (r) => logs.requestFailed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) logs.badResponses.push(`${r.status()} ${r.url()}`); });
  return logs;
}
async function openPage(route, viewport = { width: 1440, height: 1000 }) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = attachLogs(page);
  await page.goto(BASE + ROUTES[route], { waitUntil: 'networkidle' });
  return { page, logs };
}
function flushLogs(caseName, route, logs) {
  if (logs.consoleErrors.length || logs.pageErrors.length || logs.requestFailed.length || logs.badResponses.length) {
    consoleLog.push({ case: caseName, route, ...logs });
  }
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
  return `.scratch/pdf-audit/pdf-add-date/shots/${name}.png`;
}
const upload = (page, file) => page.locator('input[type=file][data-wb-file]').setInputFiles(file.startsWith('/') ? file : path.join(CORPUS, file));
async function waitForWorkspace(page, timeout = 30000) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const papers = document.querySelectorAll('[data-wb-preview] .preview-paper').length;
    return papers > 0 || (err && !err.hidden && err.textContent.trim());
  }, null, { timeout }).catch(() => {});
  await page.waitForTimeout(150);
}
async function runTool(page, timeout = 90000) {
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const link = document.querySelector('[data-wb-actions] a[download]');
    const busy = document.querySelector('[data-wb-run]')?.disabled;
    return (err && !err.hidden && err.textContent.trim()) || (link && !busy);
  }, null, { timeout }).catch(() => {});
  await page.waitForTimeout(100);
}
const errorText = (page) => page.locator('[data-wb-error]').innerText().catch(() => '');
const metaText = (page) => page.locator('[data-wb-meta]').innerText().catch(() => '');
const downloadLink = (page) => page.locator('[data-wb-actions] a[download]').first();
async function saveDownload(page, dest) {
  const link = downloadLink(page);
  if (!(await link.count())) return null;
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), link.click()]);
  await download.saveAs(dest);
  return { dest, suggested: download.suggestedFilename() };
}
async function previewState(page) {
  return page.evaluate(() => {
    const papers = [...document.querySelectorAll('[data-wb-preview] .preview-paper')];
    const stamps = papers.map((p) => p.querySelector('[data-date-stamp-preview] text')?.textContent ?? null);
    return { papers: papers.length, stamps, meta: document.querySelector('[data-generic-meta]')?.textContent ?? '' };
  });
}

// ---------------- A. Corpus sweep on app route ----------------
if (SECTIONS.has('corpus')) {
  for (const file of PDF_CORPUS) {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, file);
      await waitForWorkspace(page, file === 'protected.pdf' ? 6000 : 30000);
      const preview = await previewState(page);
      const err = (await errorText(page)).trim();
      const label = todayIso();
      if (REJECT.has(file)) {
        note('corpus-reject-preview', 'app', file, err ? `error: ${err}` : `silent, ${preview.papers} papers`);
      } else if (file === 'protected.pdf') {
        note('corpus-protected-preview', 'app', file, err ? `error: ${err}` : `silent, ${preview.papers} papers`);
      } else {
        record('corpus-preview-papers', 'app', file, true, preview.papers > 0, { papers: preview.papers });
        record('corpus-preview-label', 'app', file, label, preview.stamps.length && preview.stamps.every((s) => s === label) ? label : preview.stamps.slice(0, 3));
      }
      await runTool(page, file === 'sixty-pages.pdf' ? 150000 : 60000);
      const afterErr = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      const meta = (await metaText(page)).trim();
      if (REJECT.has(file)) {
        record('corpus-reject-run', 'app', file, 'error', afterErr ? (hasLink ? 'error + download' : 'error') : hasLink ? 'download' : 'silent', { afterErr, hasLink, meta });
        if (afterErr && !afterErr.includes(file)) record('corpus-reject-names-file', 'app', file, file, afterErr, { afterErr });
        await shot(page, `fresh-corpus-${file.replace(/\.pdf$/, '')}-reject`);
      } else if (file === 'protected.pdf') {
        note('corpus-protected-run', 'app', file, afterErr ? `error: ${afterErr}` : hasLink ? 'download produced' : 'silent', { meta, hasLink });
        if (hasLink) {
          const dest = path.join(DL, 'app-protected.pdf');
          const saved = await saveDownload(page, dest);
          if (saved) {
            const bytes = await readFile(dest);
            note('corpus-protected-output', 'app', file, 'saved', { bytes: bytes.length, hasEncryptDict: bytes.toString('latin1').includes('/Encrypt') });
            await verifyDownload({ caseName: 'corpus-protected', route: 'app', inputFile: path.join(CORPUS, file), outputFile: dest, label, password: 'secret', skipContent: true });
          }
          await shot(page, 'fresh-corpus-protected-result');
        }
      } else {
        record('corpus-run', 'app', file, 'download', afterErr ? `error: ${afterErr}` : hasLink ? 'download' : 'nothing', { meta });
        record('corpus-meta', 'app', file, true, /^\d+ pages? updated$/.test(meta), { meta });
        if (hasLink) {
          const dest = path.join(DL, `app-${file}`);
          const saved = await saveDownload(page, dest);
          record('corpus-saved', 'app', file, 'download', saved ? 'download' : 'missing', { suggested: saved?.suggested });
          record('corpus-filename', 'app', file, `${file.replace(/\.pdf$/, '')}-add-date.pdf`, saved?.suggested ?? 'none');
          if (saved) {
            const ok = await verifyDownload({ caseName: 'corpus', route: 'app', inputFile: path.join(CORPUS, file), outputFile: dest, label });
            if (!ok) await shot(page, `fresh-corpus-${file.replace(/\.pdf$/, '')}-verify-fail`);
          }
        } else {
          await shot(page, `fresh-corpus-${file.replace(/\.pdf$/, '')}-no-download`);
        }
      }
      if ((await errorText(page)).trim() && !REJECT.has(file) && file !== 'protected.pdf') await shot(page, `fresh-corpus-${file.replace(/\.pdf$/, '')}-error`);
    } finally {
      flushLogs(`corpus-${file}`, 'app', logs);
      await page.close();
    }
  }
}

// ---------------- B. Landing route sweep ----------------
if (SECTIONS.has('landing')) {
  for (const file of ['simple-3p.pdf', 'twelve-pages.pdf', 'corrupt.pdf', 'protected.pdf']) {
    const { page, logs } = await openPage('landing');
    try {
      await upload(page, file);
      await waitForWorkspace(page, file === 'protected.pdf' ? 6000 : 30000);
      const preview = await previewState(page);
      const err = (await errorText(page)).trim();
      if (REJECT.has(file)) {
        note('landing-reject-preview', 'landing', file, err ? `error: ${err}` : `silent, ${preview.papers} papers`);
      } else if (file === 'protected.pdf') {
        note('landing-protected-preview', 'landing', file, err ? `error: ${err}` : `silent, ${preview.papers} papers`);
      } else {
        record('landing-preview-papers', 'landing', file, true, preview.papers > 0, { papers: preview.papers });
      }
      await runTool(page, 60000);
      const afterErr = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      if (REJECT.has(file)) {
        record('landing-reject-run', 'landing', file, 'error', afterErr ? (hasLink ? 'error + download' : 'error') : hasLink ? 'download' : 'silent', { afterErr, hasLink });
      } else if (file === 'protected.pdf') {
        note('landing-protected-run', 'landing', file, afterErr ? `error: ${afterErr}` : hasLink ? 'download produced' : 'silent');
      } else {
        record('landing-run', 'landing', file, 'download', afterErr ? `error: ${afterErr}` : hasLink ? 'download' : 'nothing');
        if (hasLink) {
          const dest = path.join(DL, `landing-${file}`);
          const saved = await saveDownload(page, dest);
          if (saved) await verifyDownload({ caseName: 'landing', route: 'landing', inputFile: path.join(CORPUS, file), outputFile: dest, label: todayIso() });
        }
      }
    } finally {
      flushLogs(`landing-${file}`, 'landing', logs);
      await page.close();
    }
  }
}

// ---------------- C. Date label controls ----------------
if (SECTIONS.has('controls')) {
  const cases = [
    { name: 'empty-default', fill: null, expected: todayIso() },
    { name: 'custom-iso', fill: '2026-12-19', expected: '2026-12-19' },
    { name: 'custom-label', fill: 'Draft v2 2026-12-19', expected: 'Draft v2 2026-12-19' },
    { name: 'invalid-calendar-date', fill: '2026-02-31', expected: '2026-02-31' },
    { name: 'invalid-month', fill: '2026-13-45', expected: '2026-13-45' },
    { name: 'unicode', fill: 'café 19/12/2026', expected: sanitize('café 19/12/2026') },
    { name: 'markup', fill: '<b>x</b> & "q"', expected: '<b>x</b> & "q"' },
    { name: 'max-32', fill: 'W'.repeat(32), expected: 'W'.repeat(32) },
  ];
  for (const c of cases) {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      if (c.fill !== null) await page.locator('input[name="text"]').fill(c.fill);
      await page.waitForTimeout(300);
      const preview = await previewState(page);
      record('control-preview', `app-${c.name}`, 'simple-3p.pdf', c.expected, preview.stamps.length && preview.stamps.every((s) => s === c.expected) ? c.expected : preview.stamps.slice(0, 3), { expectedStyled: c.expected });
      await runTool(page);
      const err = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      record('control-run', `app-${c.name}`, 'simple-3p.pdf', 'download', err ? `error: ${err}` : hasLink ? 'download' : 'nothing');
      if (hasLink) {
        const dest = path.join(DL, `control-${c.name}.pdf`);
        const saved = await saveDownload(page, dest);
        if (saved) await verifyDownload({ caseName: `control-${c.name}`, route: `app-${c.name}`, inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, label: c.expected });
      }
      await shot(page, `fresh-control-${c.name}`);
    } finally {
      flushLogs(`control-${c.name}`, 'app', logs);
      await page.close();
    }
  }
  // maxlength enforced while typing
  {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      const input = page.locator('input[name="text"]');
      record('control-maxlength-attr', 'app', 'simple-3p.pdf', '32', (await input.getAttribute('maxlength')) ?? 'missing');
      await input.click();
      await page.keyboard.type('A'.repeat(40));
      record('control-maxlength-typed', 'app', 'simple-3p.pdf', 32, (await input.inputValue()).length);
    } finally {
      flushLogs('control-maxlength', 'app', logs);
      await page.close();
    }
  }
  // clearing a custom label falls back to today
  {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      const input = page.locator('input[name="text"]');
      await input.fill('2026-01-01');
      await page.waitForTimeout(250);
      await input.fill('');
      await page.waitForTimeout(350);
      const preview = await previewState(page);
      record('control-clear-falls-back', 'app', 'simple-3p.pdf', todayIso(), preview.stamps[0] ?? null);
    } finally {
      flushLogs('control-clear', 'app', logs);
      await page.close();
    }
  }
  // only file + text controls exist on this tool
  {
    const { page, logs } = await openPage('app');
    try {
      const controls = await page.evaluate(() => [...document.querySelectorAll('form [data-wb-field]')].map((el) => ({ tag: el.tagName, name: el.getAttribute('name'), kind: el.getAttribute('data-wb-kind') ?? el.type ?? '' })));
      record('controls-inventory', 'app', null, 'file+text only', controls.filter((c) => c.name !== 'file').map((c) => c.name).join(',') === 'text' ? 'file+text only' : JSON.stringify(controls), { controls });
    } finally {
      flushLogs('controls-inventory', 'app', logs);
      await page.close();
    }
  }
}

// ---------------- D. Invalid input ----------------
if (SECTIONS.has('invalid')) {
  for (const route of ['app', 'landing']) {
    {
      const { page, logs } = await openPage(route);
      try {
        const runVisible = await page.locator('[data-wb-run]').isVisible().catch(() => false);
        if (!runVisible) {
          note('no-file-submit', route, null, 'run button hidden until a file is chosen');
        } else {
          await page.locator('[data-wb-run]').click();
          await page.waitForTimeout(1200);
          const err = (await errorText(page)).trim();
          const link = await downloadLink(page).count();
          record('no-file-submit', route, null, 'error, no download', err ? (link ? 'error + download' : 'error') : link ? 'download' : 'silent', { err });
          await shot(page, `fresh-no-file-${route}`);
        }
      } finally {
        flushLogs('no-file-submit', route, logs);
        await page.close();
      }
    }
    for (const file of ['complex.md', 'unicode.txt', 'empty.csv']) {
      const { page, logs } = await openPage(route);
      try {
        await upload(page, file);
        await page.waitForTimeout(900);
        await runTool(page, 30000);
        const err = (await errorText(page)).trim();
        const link = await downloadLink(page).count();
        record('non-pdf', route, file, 'error', err ? (link ? 'error + download' : 'error') : link ? 'download' : 'silent', { err });
        if (err && !err.includes(file)) record('non-pdf-names-file', route, file, file, err, { err });
      } finally {
        flushLogs(`non-pdf-${file}`, route, logs);
        await page.close();
      }
    }
  }
}

// ---------------- E. Layout at both viewports ----------------
async function layoutCase(route, viewport, state) {
  const { page, logs } = await openPage(route, viewport);
  const name = `fresh-layout-${route}-${viewport.width}x${viewport.height}-${state}`;
  try {
    if (state !== 'empty') {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
    }
    if (state === 'result') await runTool(page);
    const metrics = await page.evaluate(() => {
      const de = document.documentElement;
      const vw = window.innerWidth;
      const visible = (el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        if (el.closest('[hidden]')) return false;
        return true;
      };
      const overflow = [];
      for (const el of document.querySelectorAll('body *')) {
        if (!visible(el)) continue;
        if (el.classList.contains('sr-only') || el.closest('.sr-only')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.right > vw + 1 || r.left < -1) {
          overflow.push({ tag: el.tagName, cls: String(el.className).slice(0, 50), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) });
        }
      }
      const key = [...document.querySelectorAll('form [data-wb-field], form [data-wb-run], [data-wb-actions] a, [data-app-reset]')]
        .filter(visible)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName, text: (el.textContent || el.value || '').trim().slice(0, 20), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
        });
      return {
        innerW: vw, scrollW: de.scrollWidth, clientW: de.clientWidth, bodyScrollW: document.body.scrollWidth,
        horizontalOverflow: de.scrollWidth > vw + 1,
        overflow: overflow.slice(0, 12), overflowCount: overflow.length,
        zeroSized: key.filter((k) => k.w < 4 || k.h < 4),
        offscreen: key.filter((k) => k.right > vw + 1 || k.left < -1),
        key,
      };
    });
    record('layout', route, `${viewport.width}x${viewport.height}-${state}`, false, metrics.horizontalOverflow || metrics.offscreen.length > 0, metrics);
    await shot(page, name);
  } finally {
    flushLogs(name, route, logs);
    await page.close();
  }
}
if (SECTIONS.has('layout')) {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    for (const route of ['app', 'landing']) {
      for (const state of route === 'app' ? ['empty', 'file', 'result'] : ['empty', 'file']) {
        await layoutCase(route, viewport, state);
      }
    }
  }
}

// ---------------- F. Timezone default date (observation) ----------------
if (SECTIONS.has('timezone')) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'America/Los_Angeles', acceptDownloads: true });
  const page = await context.newPage();
  const logs = attachLogs(page);
  try {
    await page.clock.install({ time: new Date('2026-03-10T23:30:00-07:00') });
    await page.goto(BASE + ROUTES.app, { waitUntil: 'networkidle' });
    const localDate = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    await upload(page, 'simple-3p.pdf');
    await waitForWorkspace(page);
    const preview = await previewState(page);
    note('timezone-default-date', 'app', 'simple-3p.pdf', preview.stamps[0] ?? null, { localDate, timezone: 'America/Los_Angeles', instant: '2026-03-10T23:30-07:00' });
    await shot(page, 'fresh-timezone-default-date');
  } finally {
    flushLogs('timezone', 'app', logs);
    await context.close();
  }
}

await browser.close();
const failed = report.filter((r) => !r.ok);
await writeFile(path.join(OUT, 'audit-fresh-report.json'), JSON.stringify({ failed, consoleLog, all: report }, null, 1));
console.log(`\nCASES ${report.length} FAILED ${failed.length}`);
if (consoleLog.length) console.log('CONSOLE/NETWORK LOGS', JSON.stringify(consoleLog, null, 1));
