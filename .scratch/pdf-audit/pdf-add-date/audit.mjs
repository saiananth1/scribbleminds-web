// pdf-add-date audit: corpus inputs on app + landing routes, the Date label control,
// invalid input, console/network capture, and download verification (pdf-lib page count,
// pdfjs per-page text presence + position + bounds).
//
// Run: node .scratch/pdf-audit/pdf-add-date/audit.mjs
// Optional: SECTIONS=corpus,landing,controls,invalid,fixtures,ui,layout,mobile,timezone
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-add-date');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads');
const FIX = path.join(OUT, 'fixtures');
await mkdir(SHOTS, { recursive: true });
await mkdir(DL, { recursive: true });
await mkdir(FIX, { recursive: true });

const SECTIONS = new Set((process.env.SECTIONS ?? 'corpus,landing,controls,invalid,fixtures,ui,layout,mobile,timezone').split(','));
const ROUTES = { app: '/app/pdf-add-date/', landing: '/pdf-tools/pdf-add-date/' };
const PDF_CORPUS = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf',
  'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
const EXPECTED_REJECT = new Set(['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf']);
const LANDING_CORPUS = ['simple-3p.pdf', 'rotated.pdf', 'twelve-pages.pdf', 'protected.pdf', 'corrupt.pdf'];

const report = [];
const findings = [];
const consoleLog = [];
function record(caseName, route, file, expected, actual, extra = {}) {
  const ok = Array.isArray(expected) ? expected.includes(actual) : actual === expected;
  report.push({ case: caseName, route, file, expected, actual, ok, ...extra });
  if (!ok) console.log(`FAIL [${caseName}] ${route} ${file ?? ''}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
  return ok;
}
function note(caseName, route, file, actual, extra = {}) {
  report.push({ case: caseName, route, file, expected: null, actual, ok: true, note: true, ...extra });
  console.log(`NOTE [${caseName}] ${route} ${file ?? ''}: ${JSON.stringify(actual)}`);
}
function bug(title, severity, detail) { findings.push({ title, severity, ...detail }); }
function todayIso() { return new Date().toISOString().slice(0, 10); }
function sanitize(value, fallback = 'DOC') { return String(value || fallback).replace(/[^\x20-\x7e]/g, ' '); }

// ---------- PDF helpers ----------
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
async function originalPageTexts(bytes) {
  const { task, doc } = await pdfjsOpen(bytes);
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.filter((it) => 'str' in it).map((it) => it.str).filter((s) => s.trim()));
    }
    return pages;
  } finally { await task.destroy(); }
}
async function imageOpCount(bytes, pageNumbers) {
  const { task, doc } = await pdfjsOpen(bytes);
  try {
    const counts = [];
    for (const n of pageNumbers) {
      const ops = await (await doc.getPage(n)).getOperatorList();
      const IMG = new Set([85, 86, 87, 88]); // paintImageXObject family ids are checked by name below
      const names = ops.fnArray.filter((fn) => IMG.has(fn));
      counts.push({ page: n, ops: names.length });
    }
    return counts;
  } finally { await task.destroy(); }
}

async function verifyStamp({ inputFile, outputFile, label, caseName, route, checkContent = true, password }) {
  const problems = [];
  const inputBytes = await readFile(inputFile);
  const outputBytes = await readFile(outputFile);
  let pageCountOk = false;
  let expectedPages = 0;
  let formFields = null;
  try {
    const inDoc = await PDFDocument.load(inputBytes, { ignoreEncryption: true, updateMetadata: false });
    const outDoc = await PDFDocument.load(outputBytes, { ignoreEncryption: true, updateMetadata: false });
    expectedPages = inDoc.getPageCount();
    pageCountOk = expectedPages === outDoc.getPageCount();
    if (!pageCountOk) problems.push(`page count ${outDoc.getPageCount()} != ${expectedPages}`);
    if (path.basename(inputFile) === 'acroform.pdf') {
      formFields = { input: inDoc.getForm().getFields().length, output: outDoc.getForm().getFields().length };
      if (formFields.input !== formFields.output) problems.push(`form fields ${formFields.output} != ${formFields.input}`);
    }
  } catch (e) {
    problems.push(`pdf-lib reopen failed: ${String(e.message).slice(0, 160)}`);
  }
  const metrics = await PDFDocument.create();
  const font = await metrics.embedFont(StandardFonts.HelveticaBold);
  const units = font.widthOfTextAtSize(label, 1);
  const perPage = [];
  let textOkPages = 0;
  try {
    const { task, doc } = await pdfjsOpen(outputBytes, password);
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
        const matches = items.filter((it) => it.str === label);
        if (!matches.length) {
          problems.push(`p${i}: label ${JSON.stringify(label)} missing (got ${items.map((it) => JSON.stringify(it.str)).filter((s) => s.trim() !== '""').slice(0, 4).join(', ') || 'no text'})`);
          perPage.push({ page: i, found: false });
          continue;
        }
        const cand = matches.map((it) => ({ it, c: mul(vp.transform, it.transform) }))
          .sort((a, b) => Math.hypot(a.c[4] - ex, a.c[5] - ey) - Math.hypot(b.c[4] - ex, b.c[5] - ey))[0];
        const c = cand.c;
        const entry = {
          page: i, rotate: page.rotate, found: true,
          x: +c[4].toFixed(2), y: +c[5].toFixed(2), ex: +ex.toFixed(2), ey: +ey.toFixed(2),
          a: +c[0].toFixed(2), b: +c[1].toFixed(2), cc: +c[2].toFixed(2), d: +c[3].toFixed(2), size: +size.toFixed(2),
          pageW: +W.toFixed(1), pageH: +H.toFixed(1), width: +cand.it.width.toFixed(2),
        };
        perPage.push(entry);
        if (Math.hypot(c[4] - ex, c[5] - ey) > 1.5) problems.push(`p${i}: at (${c[4].toFixed(1)},${c[5].toFixed(1)}) expected (${ex.toFixed(1)},${ey.toFixed(1)})`);
        if (Math.abs(c[1]) > 0.1 || Math.abs(c[2]) > 0.1 || Math.abs(c[0] - size) > 0.35 || Math.abs(c[3] + size) > 0.35) {
          problems.push(`p${i}: text matrix not upright/sized (${c[0].toFixed(2)},${c[1].toFixed(2)},${c[2].toFixed(2)},${c[3].toFixed(2)}) size ${size.toFixed(2)}`);
        }
        if (c[4] < -0.5 || c[4] + cand.it.width > W + 0.5 || c[5] - size * 0.8 < -0.5 || c[5] + size * 0.2 > H + 0.5) {
          problems.push(`p${i}: text outside page bounds`);
        }
        textOkPages += 1;
      }
    } finally { await task.destroy(); }
  } catch (e) {
    problems.push(`pdfjs failed: ${String(e.message).slice(0, 200)}`);
  }
  if (checkContent && expectedPages) {
    try {
      const before = await originalPageTexts(inputBytes);
      const after = await originalPageTexts(outputBytes);
      for (let i = 0; i < Math.min(before.length, after.length); i += 1) {
        const afterSet = after[i];
        const missing = before[i].filter((t) => !afterSet.includes(t));
        if (missing.length) problems.push(`p${i + 1}: original text lost ${JSON.stringify(missing.slice(0, 3))}`);
      }
    } catch (e) {
      problems.push(`content compare failed: ${String(e.message).slice(0, 120)}`);
    }
  }
  const ok = pageCountOk && problems.length === 0;
  record('verify-stamp', route, path.basename(inputFile), 'ok', ok ? 'ok' : problems.slice(0, 5), {
    output: path.basename(outputFile), label, pageCountOk, pagesStamped: textOkPages, expectedPages, formFields, problems, perPage,
  });
  return ok;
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
async function flushLogs(caseName, route, logs) {
  const bad = logs.consoleErrors.length + logs.pageErrors.length + logs.requestFailed.length;
  if (bad) consoleLog.push({ case: caseName, route, ...logs });
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
  return `.scratch/pdf-audit/pdf-add-date/shots/${name}.png`;
}
async function upload(page, file) {
  await page.locator('input[type=file][data-wb-file]').setInputFiles(path.join(CORPUS, file));
}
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
const fileLabel = (page) => page.locator('[data-wb-file-label]').innerText().catch(() => '');
const downloadLink = (page) => page.locator('[data-wb-actions] a[download]').first();
async function saveDownload(page, dest, timeout = 30000) {
  const link = downloadLink(page);
  if (!(await link.count())) return null;
  const [download] = await Promise.all([page.waitForEvent('download', { timeout }), link.click()]);
  await download.saveAs(dest);
  return { dest, suggested: download.suggestedFilename() };
}
async function previewState(page) {
  return page.evaluate(() => {
    const papers = [...document.querySelectorAll('[data-wb-preview] .preview-paper')];
    const stamps = papers.map((p) => {
      const svg = p.querySelector('[data-date-stamp-preview]');
      const text = svg?.querySelector('text');
      return text ? text.textContent : null;
    });
    return {
      papers: papers.length,
      stamps,
      meta: document.querySelector('[data-generic-meta]')?.textContent ?? '',
      fileLabel: document.querySelector('[data-wb-file-label]')?.textContent ?? '',
    };
  });
}
async function submitWithoutFile(page) {
  await page.locator('[data-wb-run]').click();
  await page.waitForTimeout(1200);
  return { error: (await errorText(page)).trim(), meta: (await metaText(page)).trim(), link: await downloadLink(page).count() };
}

// ---------- A. Corpus sweep on app route ----------
if (SECTIONS.has('corpus')) {
  for (const file of PDF_CORPUS) {
    const { page, logs } = await openPage('app');
    const isPdf = file.endsWith('.pdf');
    try {
      await upload(page, file);
      await waitForWorkspace(page);
      const preview = await previewState(page);
      const err = (await errorText(page)).trim();
      const expectedReject = EXPECTED_REJECT.has(file);
      const label = todayIso();
      if (expectedReject) {
        note('corpus-reject-preview', 'app', file, err ? `error: ${err}` : `silent, ${preview.papers} papers`);
      } else {
        record('corpus-preview', 'app', file, 'papers', preview.papers > 0 ? 'papers' : 'none', { papers: preview.papers, stamps: preview.stamps.slice(0, 4), err });
        const label = todayIso();
        record('corpus-preview-label', 'app', file, label, preview.stamps.every((s) => s === label) ? label : preview.stamps.slice(0, 4), {});
      }
      await runTool(page, file === 'sixty-pages.pdf' ? 120000 : 60000);
      const afterErr = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      const meta = (await metaText(page)).trim();
      if (expectedReject) {
        record('corpus-reject-run', 'app', file, ['error', 'error, no download'], afterErr ? (hasLink ? 'error + download' : 'error') : hasLink ? 'download' : 'silent', { afterErr, hasLink, meta });
      } else if (file === 'protected.pdf') {
        // Encrypted input: observe what the tool does (copy claims it is refused).
        note('corpus-protected', 'app', file, afterErr ? `error: ${afterErr}` : hasLink ? 'download produced' : 'silent', { meta, hasLink });
        if (hasLink) {
          const dest = path.join(DL, 'app-protected.pdf');
          const saved = await saveDownload(page, dest);
          if (saved) {
            const raw = (await readFile(dest)).toString('latin1');
            note('corpus-protected-output', 'app', file, 'output saved', { bytes: (await readFile(dest)).length, hasEncryptDict: raw.includes('/Encrypt') });
            await verifyStamp({ inputFile: path.join(CORPUS, file), outputFile: dest, label, caseName: 'corpus-protected', route: 'app', checkContent: false, password: 'secret' });
          }
        }
      } else {
        record('corpus-run', 'app', file, 'download', afterErr ? `error: ${afterErr}` : hasLink ? 'download' : 'nothing', { meta });
        if (hasLink) {
          const dest = path.join(DL, `app-${file}`);
          const saved = await saveDownload(page, dest);
          record('corpus-download', 'app', file, 'download', saved ? 'download' : 'missing', { suggested: saved?.suggested });
          record('corpus-filename', 'app', file, `${file.replace(/\.pdf$/, '')}-add-date.pdf`, saved?.suggested ?? 'none');
          if (saved) {
            const verified = await verifyStamp({ inputFile: path.join(CORPUS, file), outputFile: dest, label, caseName: 'corpus', route: 'app' });
            if (!verified) await shot(page, `corpus-${file.replace(/\.pdf$/, '')}-after`);
          }
        }
      }
      if ((await errorText(page)).trim() && !expectedReject) await shot(page, `corpus-${file.replace(/\.pdf$/, '')}-error`);
    } finally {
      await flushLogs(`corpus-${file}`, 'app', logs);
      await page.close();
    }
  }
}

// ---------- B. Landing route sanity sweep ----------
if (SECTIONS.has('landing')) {
  for (const file of LANDING_CORPUS) {
    const { page, logs } = await openPage('landing');
    try {
      await upload(page, file);
      await waitForWorkspace(page);
      const preview = await previewState(page);
      const err = (await errorText(page)).trim();
      if (EXPECTED_REJECT.has(file)) {
        record('landing-preview', 'landing', file, ['error shown', 'no papers'], err ? 'error shown' : preview.papers ? 'no papers' : 'silent', { err, papers: preview.papers });
        continue;
      }
      record('landing-preview', 'landing', file, 'papers', preview.papers > 0 ? 'papers' : 'none', { papers: preview.papers, stamps: preview.stamps.slice(0, 3) });
      await runTool(page, 60000);
      const afterErr = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      if (file === 'protected.pdf') {
        note('landing-protected', 'landing', file, afterErr ? `error: ${afterErr}` : hasLink ? 'download produced' : 'silent');
      } else {
        record('landing-run', 'landing', file, 'download', afterErr ? `error: ${afterErr}` : hasLink ? 'download' : 'nothing');
        if (hasLink) {
          const dest = path.join(DL, `landing-${file}`);
          const saved = await saveDownload(page, dest);
          record('landing-download', 'landing', file, 'download', saved ? 'download' : 'missing');
          if (saved) await verifyStamp({ inputFile: path.join(CORPUS, file), outputFile: dest, label: todayIso(), caseName: 'landing', route: 'landing' });
        }
      }
    } finally {
      await flushLogs(`landing-${file}`, 'landing', logs);
      await page.close();
    }
  }
}

// ---------- C. Date label control matrix ----------
if (SECTIONS.has('controls')) {
  const cases = [
    { name: 'empty-default', fill: null, check: (v) => v === todayIso(), expect: 'today ISO date' },
    { name: 'custom-iso-date', fill: '2026-12-19', check: (v) => v === '2026-12-19', expect: '2026-12-19' },
    { name: 'custom-label', fill: 'Draft v2 2026-12-19', check: (v) => v === 'Draft v2 2026-12-19', expect: 'Draft v2 2026-12-19' },
    { name: 'invalid-calendar-date', fill: '2026-02-31', check: (v) => v === '2026-02-31', expect: '2026-02-31 (free-text label, stamped verbatim)' },
    { name: 'unicode', fill: 'café 19/12/2026', check: (v) => v === sanitize('café 19/12/2026'), expect: sanitize('café 19/12/2026') },
    { name: 'markup-chars', fill: '<b>x</b> & "q"', check: (v) => v === '<b>x</b> & "q"', expect: '<b>x</b> & "q"' },
  ];
  for (const c of cases) {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      if (c.fill !== null) await page.locator('input[name="text"]').fill(c.fill);
      await page.waitForTimeout(250);
      const preview = await previewState(page);
      const expectedLabel = c.fill === null ? todayIso() : sanitize(c.fill);
      const previewOk = preview.stamps.length > 0 && preview.stamps.every((s) => s === expectedLabel);
      record('control-preview', `app-${c.name}`, 'simple-3p.pdf', expectedLabel, previewOk ? expectedLabel : preview.stamps.slice(0, 4), { expectNote: c.expect });
      await runTool(page);
      const err = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      record('control-run', `app-${c.name}`, 'simple-3p.pdf', 'download', err ? `error: ${err}` : hasLink ? 'download' : 'nothing');
      if (hasLink) {
        const dest = path.join(DL, `control-${c.name}.pdf`);
        const saved = await saveDownload(page, dest);
        if (saved) await verifyStamp({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, label: expectedLabel, caseName: `control-${c.name}`, route: 'app' });
      }
      await page.screenshot({ path: path.join(SHOTS, `control-${c.name}.png`), fullPage: true });
    } finally {
      await flushLogs(`control-${c.name}`, 'app', logs);
      await page.close();
    }
  }

  // maxlength enforcement (typed, like a user)
  {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      const input = page.locator('input[name="text"]');
      const maxLength = await input.getAttribute('maxlength');
      record('control-maxlength-attr', 'app', 'simple-3p.pdf', '32', maxLength ?? 'missing');
      await input.click();
      await page.keyboard.type('A'.repeat(40));
      const value = await input.inputValue();
      record('control-maxlength-typed', 'app', 'simple-3p.pdf', 32, value.length, { value });
      await page.waitForTimeout(200);
      const preview = await previewState(page);
      record('control-maxlength-preview', 'app', 'simple-3p.pdf', 'A'.repeat(32), preview.stamps[0] ?? null);
      await runTool(page);
      const hasLink = (await downloadLink(page).count()) > 0;
      if (hasLink) {
        const dest = path.join(DL, 'control-maxlength.pdf');
        const saved = await saveDownload(page, dest);
        if (saved) await verifyStamp({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, label: 'A'.repeat(32), caseName: 'control-maxlength', route: 'app' });
      }
    } finally {
      await flushLogs('control-maxlength', 'app', logs);
      await page.close();
    }
  }
}

// ---------- D. Invalid input ----------
if (SECTIONS.has('invalid')) {
  for (const route of ['app', 'landing']) {
    {
      const { page, logs } = await openPage(route);
      try {
        const r = await submitWithoutFile(page);
        record('no-file-submit', route, null, 'error shown', r.error ? 'error shown' : r.link ? 'download' : 'silent', r);
        await shot(page, `no-file-submit-${route}`);
      } finally {
        await flushLogs('no-file-submit', route, logs);
        await page.close();
      }
    }
    for (const file of ['complex.md', 'unicode.txt', 'empty.csv']) {
      const { page, logs } = await openPage(route);
      try {
        await page.locator('input[type=file][data-wb-file]').setInputFiles(path.join(CORPUS, file));
        await page.waitForTimeout(800);
        const label = await fileLabel(page);
        await runTool(page, 30000);
        const err = (await errorText(page)).trim();
        const hasLink = (await downloadLink(page).count()) > 0;
        record('non-pdf', route, file, 'error, no download', err ? (hasLink ? 'error + download' : 'error') : hasLink ? 'download' : 'silent', { err, label, hasLink });
      } finally {
        await flushLogs(`non-pdf-${file}`, route, logs);
        await page.close();
      }
    }
  }
}

// ---------- E. Extra fixtures (cropbox offset, rotated cropbox, tiny page) ----------
if (SECTIONS.has('fixtures')) {
  {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const p1 = doc.addPage([612, 792]);
    p1.drawText('Offset crop page', { x: 60, y: 400, size: 18, font });
    p1.setCropBox(50, 100, 300, 500);
    const p2 = doc.addPage([612, 792]);
    p2.drawText('Rotated + offset crop', { x: 60, y: 400, size: 18, font });
    p2.setCropBox(40, 60, 400, 500);
    p2.setRotation(degrees(90));
    await writeFile(path.join(FIX, 'cropbox-offset.pdf'), await doc.save());
  }
  {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const p = doc.addPage([60, 40]);
    p.drawText('x', { x: 2, y: 2, size: 4, font });
    await writeFile(path.join(FIX, 'tiny-page.pdf'), await doc.save());
  }

  for (const [fixture, label] of [['cropbox-offset.pdf', 'W'.repeat(32)], ['tiny-page.pdf', 'W'.repeat(32)]]) {
    const { page, logs } = await openPage('app');
    try {
      await page.locator('input[type=file][data-wb-file]').setInputFiles(path.join(FIX, fixture));
      await waitForWorkspace(page);
      await page.locator('input[name="text"]').fill(label);
      await page.waitForTimeout(250);
      await runTool(page);
      const err = (await errorText(page)).trim();
      const hasLink = (await downloadLink(page).count()) > 0;
      record('fixture-run', 'app', fixture, 'download', err ? `error: ${err}` : hasLink ? 'download' : 'nothing');
      if (hasLink) {
        const dest = path.join(DL, `fixture-${fixture}`);
        const saved = await saveDownload(page, dest);
        if (saved) await verifyStamp({ inputFile: path.join(FIX, fixture), outputFile: dest, label, caseName: `fixture-${fixture}`, route: 'app' });
      } else {
        await shot(page, `fixture-${fixture.replace(/\.pdf$/, '')}-error`);
      }
    } finally {
      await flushLogs(`fixture-${fixture}`, 'app', logs);
      await page.close();
    }
  }
}

// ---------- F. Workspace controls: Upload again, Export As, Delete, Reset ----------
if (SECTIONS.has('ui')) {
  // Upload again replaces the document.
  {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.locator('[data-upload-again]').click(),
      ]);
      await chooser.setFiles(path.join(CORPUS, 'one-page.pdf'));
      await page.waitForTimeout(2500);
      const label = await fileLabel(page);
      const preview = await previewState(page);
      record('upload-again', 'app', 'one-page.pdf', 'one-page.pdf', label.includes('one-page.pdf') ? 'one-page.pdf' : label, { papers: preview.papers });
    } finally {
      await flushLogs('upload-again', 'app', logs);
      await page.close();
    }
  }
  // Export As PNG + delete result + reset tool.
  {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
      await runTool(page);
      const hasLink = (await downloadLink(page).count()) > 0;
      record('ui-result', 'app', 'simple-3p.pdf', 'download', hasLink ? 'download' : 'nothing');
      if (hasLink) {
        await page.getByRole('button', { name: 'Export As' }).click();
        const menuVisible = await page.getByRole('menuitem', { name: 'Image (.png)' }).isVisible();
        record('export-menu', 'app', 'simple-3p.pdf', true, menuVisible);
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 60000 }),
          page.getByRole('menuitem', { name: 'Image (.png)' }).click(),
        ]);
        const dest = path.join(DL, `export-${download.suggestedFilename()}`);
        await download.saveAs(dest);
        record('export-png', 'app', 'simple-3p.pdf', 'download', 'download', { suggested: download.suggestedFilename() });
        const status = (await page.locator('[data-wb-status]').innerText().catch(() => '')).trim();
        note('export-status', 'app', 'simple-3p.pdf', status);
        await page.getByRole('button', { name: 'Delete result' }).click();
        await page.waitForTimeout(500);
        const afterDelete = await page.evaluate(() => ({
          files: document.querySelector('[data-wb-file-label]')?.textContent ?? '',
          links: document.querySelectorAll('[data-wb-actions] a[download]').length,
          papers: document.querySelectorAll('[data-wb-preview] .preview-paper').length,
          stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
        }));
        record('delete-result', 'app', 'simple-3p.pdf', 'files cleared, no download', `${afterDelete.links === 0 && afterDelete.papers === 0 ? 'files cleared' : 'leftover'}, no download`, afterDelete);
      }
    } finally {
      await flushLogs('ui-export-delete', 'app', logs);
      await page.close();
    }
  }
  {
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'twelve-pages.pdf');
      await waitForWorkspace(page);
      await page.locator('input[name="text"]').fill('2026-01-02');
      await runTool(page);
      await page.locator('[data-app-reset]').click();
      await page.waitForTimeout(700);
      const state = await page.evaluate(() => ({
        text: document.querySelector('input[name="text"]')?.value,
        fileLabel: document.querySelector('[data-wb-file-label]')?.textContent ?? '',
        links: document.querySelectorAll('[data-wb-actions] a[download]').length,
        papers: document.querySelectorAll('[data-wb-preview] .preview-paper').length,
        stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
      }));
      record('reset-tool', 'app', 'twelve-pages.pdf', 'empty', `${state.text === '' && state.links === 0 && state.papers === 0 ? 'empty' : 'leftover'}`, state);
    } finally {
      await flushLogs('reset-tool', 'app', logs);
      await page.close();
    }
  }
}

// ---------- G. Layout at both viewports ----------
async function layoutCase(route, viewport, state) {
  const { page, logs } = await openPage(route, viewport);
  const name = `layout-${route}-${viewport.width}x${viewport.height}-${state}`;
  try {
    if (state !== 'empty') {
      await upload(page, 'simple-3p.pdf');
      await waitForWorkspace(page);
    }
    if (state === 'result') await runTool(page);
    const metrics = await page.evaluate(() => {
      const de = document.documentElement;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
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
          overflow.push({
            tag: el.tagName, cls: String(el.className).slice(0, 60),
            left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top),
            text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
          });
        }
      }
      const key = [...document.querySelectorAll('form [data-wb-field], form [data-wb-run], [data-wb-actions] a, [data-app-reset]')]
        .filter(visible)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName, text: (el.textContent || el.value || '').trim().slice(0, 24), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
        });
      return {
        innerW: vw, innerH: vh,
        scrollW: de.scrollWidth, clientW: de.clientWidth, bodyScrollW: document.body.scrollWidth,
        horizontalOverflow: de.scrollWidth > vw + 1,
        overflow: overflow.slice(0, 15), overflowCount: overflow.length,
        key,
        zeroSized: key.filter((k) => k.w < 4 || k.h < 4),
        offscreen: key.filter((k) => k.right > vw + 1 || k.left < -1),
        belowFold: key.filter((k) => k.top > vh),
      };
    });
    record(`layout-${state}`, route, `${viewport.width}x${viewport.height}`, false, metrics.horizontalOverflow, metrics);
    if (metrics.horizontalOverflow || metrics.offscreen.length) await shot(page, name);
    else await shot(page, name);
    return metrics;
  } finally {
    await flushLogs(name, route, logs);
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

// ---------- H. Mobile functional run ----------
if (SECTIONS.has('mobile')) {
  const { page, logs } = await openPage('app', { width: 390, height: 844 });
  try {
    await upload(page, 'simple-3p.pdf');
    await waitForWorkspace(page);
    await page.locator('input[name="text"]').fill('2026-12-19');
    await runTool(page);
    const err = (await errorText(page)).trim();
    const hasLink = (await downloadLink(page).count()) > 0;
    record('mobile-run', 'app', 'simple-3p.pdf', 'download', err ? `error: ${err}` : hasLink ? 'download' : 'nothing');
    if (hasLink) {
      const dest = path.join(DL, 'mobile-simple-3p.pdf');
      const saved = await saveDownload(page, dest);
      if (saved) await verifyStamp({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, label: '2026-12-19', caseName: 'mobile', route: 'app' });
    }
    await shot(page, 'mobile-result');
  } finally {
    await flushLogs('mobile-run', 'app', logs);
    await page.close();
  }
}

// ---------- I. Timezone check: "today" is UTC, not the user's local date ----------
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
    await page.locator('input[type=file][data-wb-file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
    await waitForWorkspace(page);
    const preview = await previewState(page);
    record('timezone-default-date', 'app', 'simple-3p.pdf', localDate, preview.stamps[0] ?? null, { localDate, utcDate: '2026-03-11', timezone: 'America/Los_Angeles', time: '2026-03-10T23:30-07:00' });
    await runTool(page);
    const hasLink = (await downloadLink(page).count()) > 0;
    if (hasLink) {
      const dest = path.join(DL, 'timezone-default.pdf');
      const saved = await saveDownload(page, dest);
      if (saved) await verifyStamp({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, label: '2026-03-11', caseName: 'timezone', route: 'app' });
    }
  } finally {
    await flushLogs('timezone', 'app', logs);
    await context.close();
  }
}

await browser.close();
const failed = report.filter((r) => !r.ok);
await writeFile(path.join(OUT, 'audit-report.json'), JSON.stringify({ failed, consoleLog, findings, all: report }, null, 1));
console.log(`\nCASES ${report.length} FAILED ${failed.length}`);
if (consoleLog.length) console.log('CONSOLE/NETWORK LOGS', JSON.stringify(consoleLog, null, 1));
