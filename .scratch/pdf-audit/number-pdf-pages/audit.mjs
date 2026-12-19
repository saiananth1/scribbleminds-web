// Number PDF Pages audit: corpus inputs on both routes, every control, invalid input,
// console/network capture, download verification (pdf-lib page count + pdfjs per-page
// text position), preview behavior.
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/number-pdf-pages');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads');
await mkdir(SHOTS, { recursive: true });
await mkdir(DL, { recursive: true });

// ---------- Extra fixtures ----------
const FIXTURES = path.join(OUT, 'fixtures');
await mkdir(FIXTURES, { recursive: true });
async function makeFixtures() {
  const { PDFDocument: Doc, StandardFonts, rgb } = await import('pdf-lib');
  // Offset CropBox: page 1 visible area is 300x500 at (50,100) inside a 612x792 MediaBox.
  const crop = await Doc.create();
  const font = await crop.embedFont(StandardFonts.Helvetica);
  const p1 = crop.addPage([612, 792]);
  p1.drawText('Offset crop page', { x: 60, y: 400, size: 18, font, color: rgb(0.2, 0.2, 0.2) });
  p1.setCropBox(50, 100, 300, 500);
  const p2 = crop.addPage([612, 792]);
  p2.drawText('Plain second page', { x: 40, y: 700, size: 18, font });
  await writeFile(path.join(FIXTURES, 'cropbox-offset.pdf'), await crop.save());
  // 101 pages: over the 100-page limit.
  const big = await Doc.create();
  const bigFont = await big.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 101; i += 1) {
    const p = big.addPage([612, 792]);
    p.drawText(`Bulk page ${i}`, { x: 40, y: 700, size: 14, font: bigFont });
  }
  await writeFile(path.join(FIXTURES, 'too-many-pages.pdf'), await big.save());
}
await makeFixtures();

const ROUTES = { app: '/app/number-pdf-pages/', landing: '/pdf-tools/number-pdf-pages/' };
const MARGINS = { close: 12, standard: 24, generous: 40 };const PDF_CORPUS = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf',
  'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
const EXPECTED_REJECT = new Set(['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf']);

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
async function pageGeometry(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      pages.push({ width: vp.width, height: vp.height, rotate: page.rotate });
    }
    return { pages, numPages: doc.numPages };
  } finally {
    await task.destroy();
  }
}

function mul(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

async function verifyNumbered({ inputFile, outputFile, start, position, margin, label }) {
  const inputBytes = await readFile(inputFile);
  const outputBytes = await readFile(outputFile);
  const geometry = await pageGeometry(inputBytes);
  const outDoc = await PDFDocument.load(outputBytes, { updateMetadata: false });
  const pageCountOk = outDoc.getPageCount() === geometry.numPages;
  const task = getDocument({ data: new Uint8Array(outputBytes), useSystemFonts: true });
  const problems = [];
  const pagesSeen = [];
  try {
    const doc = await task.promise;
    if (doc.numPages !== geometry.numPages) problems.push(`pdfjs page count ${doc.numPages} != ${geometry.numPages}`);
    const [row, column] = position.split('-');
    for (let i = 1; i <= doc.numPages; i += 1) {
      const expected = String(start + i - 1);
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const { width: W, height: H } = vp;
      const content = await page.getTextContent();
      const candidates = content.items.filter((it) => 'str' in it && it.str.trim() === expected).map((it) => {
        const t = it.transform;
        const c = mul(vp.transform, t);
        return { t, c, width: it.width, height: it.height };
      });
      if (!candidates.length) { problems.push(`page ${i}: number "${expected}" not found`); continue; }
      // Choose the item closest to the expected baseline position.
      const q = candidates.map((cand) => {
        const size = cand.height;
        const length = cand.width;
        const dx = Math.min(MARGINS[margin], W * 0.1);
        const dy = Math.min(MARGINS[margin], H * 0.1);
        const ex = column === 'left' ? dx : column === 'right' ? W - dx - length : (W - length) / 2;
        const baseline = row === 'bottom' ? dy : H - dy - size;
        const ey = H - baseline;
        return { ...cand, size, length, ex, ey, dist: Math.hypot(cand.c[4] - ex, cand.c[5] - ey) };
      }).sort((a, b) => a.dist - b.dist);
      const best = q[0];
      pagesSeen.push({ page: i, rotate: geometry.pages[i - 1]?.rotate ?? 0, text: expected, x: +best.c[4].toFixed(2), y: +best.c[5].toFixed(2), ex: +best.ex.toFixed(2), ey: +best.ey.toFixed(2), size: +best.size.toFixed(2), width: +best.length.toFixed(2), pageW: W, pageH: H, candidates: candidates.length });
      if (best.dist > 1.2) problems.push(`page ${i}: "${expected}" at (${best.c[4].toFixed(1)},${best.c[5].toFixed(1)}) expected (${best.ex.toFixed(1)},${best.ey.toFixed(1)})`);
      const [a, b, cc, d] = best.c;
      if (Math.abs(b) > 0.06 * best.size || Math.abs(cc) > 0.06 * best.size || Math.abs(Math.hypot(a, b) - best.size) > 0.02 * best.size) {
        problems.push(`page ${i}: text not upright/sized (matrix ${a.toFixed(2)},${b.toFixed(2)},${cc.toFixed(2)},${d.toFixed(2)} size ${best.size})`);
      }
      if (best.c[4] < -0.5 || best.c[4] + best.length > W + 0.5 || best.c[5] - best.size * 0.75 < -0.5 || best.c[5] + best.size * 0.25 > H + 0.5) {
        problems.push(`page ${i}: text outside page bounds`);
      }
    }
  } finally {
    await task.destroy();
  }
  const ok = pageCountOk && problems.length === 0;
  record('verify-numbered', label, inputFile.split('/').pop(), 'ok', ok ? 'ok' : problems.slice(0, 4), { pageCountOk, problems, pages: pagesSeen });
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
function flushLogs(caseName, route, logs) {
  const bad = logs.consoleErrors.length + logs.pageErrors.length + logs.requestFailed.length;
  if (bad) consoleLog.push({ case: caseName, route, ...logs });
}
async function upload(page, file) {
  await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, file));
}
async function waitForFileState(page) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-group-error]')?.textContent?.trim()
      || document.querySelector('[data-error]')?.textContent?.trim();
    const listed = document.querySelectorAll('[data-files] li').length > 0;
    const choose = document.querySelector('[data-choose]');
    return (err || listed) && choose && !choose.disabled;
  }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(100);
}
async function waitForPreview(page, timeout = 25000) {
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout }).catch(() => {});
  await page.waitForTimeout(150);
}
async function runAndWait(page, timeout = 90000) {
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-error]')?.textContent?.trim();
    const results = document.querySelector('[data-results]');
    const busy = document.querySelector('[data-controls]')?.getAttribute('aria-busy') === 'true';
    return (err || (results && !results.hidden)) && !busy;
  }, null, { timeout });
  await page.waitForTimeout(100);
}
async function saveDownload(page, dest) {
  const link = page.locator('[data-result-list] a[download]').first();
  if (!(await link.count())) return null;
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  await download.saveAs(dest);
  return { dest, suggested: download.suggestedFilename() };
}
const errorText = (page) => page.locator('[data-error]').innerText().catch(() => '');
const groupErrorText = (page) => page.locator('[data-group-error]').innerText().catch(() => '');
const statusText = (page) => page.locator('[data-status]').innerText().catch(() => '');
const resultVisible = (page) => page.locator('[data-results]').isVisible().catch(() => false);
async function previewState(page) {
  return page.evaluate(() => {
    const papers = [...document.querySelectorAll('[data-generic-preview] .preview-paper')];
    const svgs = papers.map((p) => p.querySelector('svg')).filter(Boolean);
    return {
      papers: papers.length,
      pageCount: document.querySelector('[data-generic-preview] .preview-pages')?.dataset.pageCount ?? null,
      numbers: svgs.map((s) => s.textContent),
      positions: svgs.map((s) => s.dataset.position ?? null),
      margins: svgs.map((s) => s.dataset.margin ?? null),
      transforms: svgs.map((s) => s.querySelector('text, g')?.getAttribute('transform')),
      live: document.querySelector('[data-number-live]')?.textContent ?? '',
    };
  });
}

// ---------- Corpus sweep ----------
for (const route of ['app', 'landing']) {
  for (const file of PDF_CORPUS) {
    const { page, logs } = await openPage(route);
    try {
      await upload(page, file);
      await waitForFileState(page);
      const groupErr = (await groupErrorText(page)).trim();
      const summaryErr = (await errorText(page)).trim();
      const listed = await page.locator('[data-files] li').count();
      const rejected = EXPECTED_REJECT.has(file);
      if (rejected) {
        await runAndWait(page, 30000).catch(() => {});
        const afterErr = (await errorText(page)).trim();
        record('corpus-reject', route, file, 'error shown', groupErr || summaryErr || afterErr ? 'error shown' : 'silent', {
          groupErr, summaryErr, afterErr, listed,
        });
      } else {
        record('corpus-open', route, file, 'listed', listed > 0 ? 'listed' : 'not-listed', { groupErr, summaryErr });
        await waitForPreview(page);
        const before = await previewState(page);
        record('corpus-preview', route, file, 'pages rendered', before.papers > 0 ? 'pages rendered' : 'none', { papers: before.papers, pageCount: before.pageCount });
        await runAndWait(page);
        const err = (await errorText(page)).trim();
        record('corpus-run', route, file, 'result', err ? `error: ${err}` : (await resultVisible(page)) ? 'result' : 'nothing');
        if (!err && (await resultVisible(page))) {
          const dest = path.join(DL, `${route}-${file.replace(/\.pdf$/, '')}-numbered.pdf`);
          const saved = await saveDownload(page, dest);
          record('corpus-download', route, file, 'download', saved ? 'download' : 'missing', { suggested: saved?.suggested });
          if (saved) await verifyNumbered({ inputFile: path.join(CORPUS, file), outputFile: dest, start: 1, position: 'bottom-center', margin: 'standard', label: `${route}-corpus-${file}` });
        }
      }
    } finally {
      flushLogs(`corpus-${file}`, route, logs);
      await page.close();
    }
  }
}

// ---------- Non-PDF / empty / protected messages ----------
for (const route of ['app', 'landing']) {
  for (const file of ['complex.md', 'zero-byte.pdf']) {
    const { page, logs } = await openPage(route);
    try {
      await upload(page, file);
      await page.waitForTimeout(1200);
      const groupErr = (await groupErrorText(page)).trim();
      const summaryErr = (await errorText(page)).trim();
      const listed = await page.locator('[data-files] li').count();
      record('bad-input-file', route, file, 'rejected with message', groupErr || summaryErr ? 'rejected with message' : `silent (listed ${listed})`, { groupErr, summaryErr, listed });
    } finally {
      flushLogs(`badfile-${file}`, route, logs);
      await page.close();
    }
  }
}

// ---------- Controls matrix (app route, simple-3p) ----------
const POSITIONS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];
let ctl = 0;
for (const position of POSITIONS) {
  for (const margin of Object.keys(MARGINS)) {
    ctl += 1;
    const { page, logs } = await openPage('app');
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForFileState(page);
      await waitForPreview(page);
      await page.locator(`input[name=position][value="${position}"]`).check();
      await page.locator('select[name=margin]').selectOption(margin);
      await page.waitForTimeout(250);
      const preview = await previewState(page);
      record('control-preview-position', `app-${position}-${margin}`, 'simple-3p.pdf', position, preview.positions[0] ?? null, { margin: preview.margins[0] });
      record('control-preview-margin', `app-${position}-${margin}`, 'simple-3p.pdf', margin, preview.margins[0] ?? null);
      await runAndWait(page);
      const err = (await errorText(page)).trim();
      record('control-run', `app-${position}-${margin}`, 'simple-3p.pdf', 'result', err ? `error: ${err}` : (await resultVisible(page)) ? 'result' : 'nothing');
      if (!err) {
        const dest = path.join(DL, `control-${position}-${margin}.pdf`);
        const saved = await saveDownload(page, dest);
        record('control-download', `app-${position}-${margin}`, 'simple-3p.pdf', 'download', saved ? 'download' : 'missing');
        if (saved) await verifyNumbered({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, start: 1, position, margin, label: `control-${position}-${margin}` });
      }
      if (ctl === 1) await page.screenshot({ path: path.join(SHOTS, 'controls-first-run.png'), fullPage: true });
    } finally {
      flushLogs(`controls-${position}-${margin}`, 'app', logs);
      await page.close();
    }
  }
}

// ---------- Offset CropBox + page-limit fixtures ----------
for (const route of ['app']) {
  const { page, logs } = await openPage(route);
  try {
    await page.locator('input[type=file]').setInputFiles(path.join(FIXTURES, 'cropbox-offset.pdf'));
    await waitForFileState(page);
    await waitForPreview(page);
    await page.locator('input[name=position][value=bottom-right]').check();
    await page.locator('select[name=margin]').selectOption('generous');
    await page.locator('input[name=start]').fill('3');
    await runAndWait(page);
    const err = (await errorText(page)).trim();
    record('cropbox-run', route, 'cropbox-offset.pdf', 'result', err ? `error: ${err}` : (await resultVisible(page)) ? 'result' : 'nothing');
    if (!err) {
      const dest = path.join(DL, 'cropbox-offset-numbered.pdf');
      const saved = await saveDownload(page, dest);
      if (saved) await verifyNumbered({ inputFile: path.join(FIXTURES, 'cropbox-offset.pdf'), outputFile: dest, start: 3, position: 'bottom-right', margin: 'generous', label: 'cropbox-offset' });
    }
  } finally {
    flushLogs('cropbox-offset', route, logs);
    await page.close();
  }
}
{
  const { page, logs } = await openPage('app');
  try {
    await page.locator('input[type=file]').setInputFiles(path.join(FIXTURES, 'too-many-pages.pdf'));
    await waitForFileState(page);
    await runAndWait(page, 60000).catch(() => {});
    const err = (await errorText(page)).trim();
    record('page-limit', 'app', 'too-many-pages.pdf', 'error mentions 100 pages', /100 pages/.test(err) ? 'error mentions 100 pages' : (err || 'no error'), { err, result: await resultVisible(page) });
  } finally {
    flushLogs('page-limit', 'app', logs);
    await page.close();
  }
}

// ---------- Start number control ----------
for (const start of ['5', '999999']) {
  const { page, logs } = await openPage('app');
  try {
    await upload(page, 'simple-3p.pdf');
    await waitForFileState(page);
    await waitForPreview(page);
    await page.locator('input[name=start]').fill(start);
    await page.waitForTimeout(250);
    const preview = await previewState(page);
    const expected = [Number(start), Number(start) + 1, Number(start) + 2].map(String);
    record('start-preview', `app-start-${start}`, 'simple-3p.pdf', expected.join(','), preview.numbers.slice(0, 3).join(','));
    await runAndWait(page);
    const err = (await errorText(page)).trim();
    record('start-run', `app-start-${start}`, 'simple-3p.pdf', 'result', err ? `error: ${err}` : (await resultVisible(page)) ? 'result' : 'nothing');
    if (!err) {
      const dest = path.join(DL, `start-${start}.pdf`);
      const saved = await saveDownload(page, dest);
      if (saved) await verifyNumbered({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: dest, start: Number(start), position: 'bottom-center', margin: 'standard', label: `start-${start}` });
    }
  } finally {
    flushLogs(`start-${start}`, 'app', logs);
    await page.close();
  }
}

// ---------- Invalid start values ----------
for (const route of ['app', 'landing']) {
  for (const [label, value] of [['zero', '0'], ['negative', '-1'], ['too-large', '1000000'], ['decimal', '1.5'], ['empty', '']]) {
    const { page, logs } = await openPage(route);
    try {
      await upload(page, 'simple-3p.pdf');
      await waitForFileState(page);
      const input = page.locator('input[name=start]');
      await input.fill(value);
      await page.locator('[data-run]').click();
      await page.waitForTimeout(700);
      const summaryErr = (await errorText(page)).trim();
      const inlineErr = await page.locator('[data-option-error]').first().innerText().catch(() => '');
      const shown = await resultVisible(page);
      record('invalid-start', `${route}-${label}`, 'simple-3p.pdf', 'blocked with message', summaryErr || inlineErr ? 'blocked with message' : shown ? 'produced result' : 'silent', { summaryErr, inlineErr: inlineErr.trim(), shown });
      record('invalid-start-no-result', `${route}-${label}`, 'simple-3p.pdf', false, shown);
    } finally {
      flushLogs(`invalid-start-${label}`, route, logs);
      await page.close();
    }
  }
}

// ---------- Landing route sanity runs ----------
{
  const { page, logs } = await openPage('landing');
  try {
    await upload(page, 'rotated.pdf');
    await waitForFileState(page);
    await waitForPreview(page);
    await page.locator('input[name=position][value=top-left]').check();
    await page.locator('select[name=margin]').selectOption('generous');
    await page.locator('input[name=start]').fill('7');
    await page.waitForTimeout(300);
    const preview = await previewState(page);
    record('landing-preview', 'landing', 'rotated.pdf', 'top-left', preview.positions[0] ?? null, { margin: preview.margins[0], numbers: preview.numbers.slice(0, 4) });
    await runAndWait(page);
    const err = (await errorText(page)).trim();
    record('landing-run', 'landing', 'rotated.pdf', 'result', err ? `error: ${err}` : (await resultVisible(page)) ? 'result' : 'nothing');
    if (!err) {
      const dest = path.join(DL, 'landing-rotated-top-left-generous-start7.pdf');
      const saved = await saveDownload(page, dest);
      if (saved) await verifyNumbered({ inputFile: path.join(CORPUS, 'rotated.pdf'), outputFile: dest, start: 7, position: 'top-left', margin: 'generous', label: 'landing-rotated' });
    }
    await page.screenshot({ path: path.join(SHOTS, 'landing-result-rotated.png'), fullPage: true });
  } finally {
    flushLogs('landing-sanity', 'landing', logs);
    await page.close();
  }
}

// ---------- Reset control ----------
{
  const { page, logs } = await openPage('app');
  try {
    await upload(page, 'simple-3p.pdf');
    await waitForFileState(page);
    await page.locator('input[name=position][value=top-right]').check();
    await page.locator('select[name=margin]').selectOption('generous');
    await page.locator('input[name=start]').fill('9');
    await runAndWait(page);
    await saveDownload(page, path.join(DL, 'reset-before.pdf'));
    await page.getByRole('button', { name: /start over/i }).first().click();
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => ({
      files: document.querySelectorAll('[data-files] li').length,
      start: document.querySelector('input[name=start]')?.value,
      margin: document.querySelector('select[name=margin]')?.value,
      position: document.querySelector('input[name=position]:checked')?.value,
      resultsHidden: document.querySelector('[data-results]')?.hidden,
      previewPapers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
    }));
    record('reset', 'app', 'simple-3p.pdf', 'files:0 start:1 margin:standard position:bottom-center resultsHidden:true',
      `files:${state.files} start:${state.start} margin:${state.margin} position:${state.position} resultsHidden:${state.resultsHidden}`);
  } finally {
    flushLogs('reset', 'app', logs);
    await page.close();
  }
}

await browser.close();
const failed = report.filter((r) => !r.ok);
await writeFile(path.join(OUT, 'audit-report.json'), JSON.stringify({ failed, consoleLog, findings, all: report }, null, 1));
console.log(`\nCASES ${report.length} FAILED ${failed.length}`);
console.log('CONSOLE LOGS', JSON.stringify(consoleLog, null, 1));
