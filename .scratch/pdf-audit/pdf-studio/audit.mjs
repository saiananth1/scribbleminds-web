// pdf-studio audit: corpus runs, every mode, edge inputs, downloads verified.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PDFDocument, PDFArray } = require('pdf-lib');

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-studio');
fs.mkdirSync(OUT, { recursive: true });

const consoleEvents = [];
const results = [];
let currentLabel = 'boot';

const logLines = [];
const log = (s) => { logLines.push(s); console.log(s); };

function pageSignature(doc, page) {
  const contents = page.node.Contents();
  const arr = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  const chunks = [];
  for (const ref of arr) {
    const stream = doc.context.lookup(ref);
    if (stream && typeof stream.getContents === 'function') {
      try { chunks.push(Buffer.from(stream.getContents())); } catch { /* ignore */ }
    }
  }
  const hash = crypto.createHash('md5').update(Buffer.concat(chunks)).digest('hex').slice(0, 10);
  return `${Math.round(page.getWidth())}x${Math.round(page.getHeight())}@${page.getRotation().angle}#${hash}`;
}
function signatures(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: true }).then((doc) => doc.getPages().map((p) => pageSignature(doc, p)));
}

// Mirrors src/tools/suite/pdf-extras.ts parsePageRanges for expectation only.
function parseRanges(text, total) {
  const out = new Set();
  for (const part of String(text ?? '').split(/[,，]/)) {
    const t = part.trim();
    if (!t) continue;
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(t);
    if (m) {
      const lo = Math.max(1, Math.min(Number(m[1]), Number(m[2])));
      const hi = Math.min(total, Math.max(Number(m[1]), Number(m[2])));
      for (let i = lo; i <= hi; i += 1) out.add(i - 1);
    } else if (/^\d+$/.test(t)) {
      const n = Number(t);
      if (n >= 1 && n <= total) out.add(n - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}
function expectedOrder(srcSigs, mode, pagesText) {
  const all = srcSigs.map((_, i) => i);
  if (mode === 'reverse') return [...all].reverse();
  if (mode === 'delete') { const drop = new Set(parseRanges(pagesText, srcSigs.length)); return all.filter((i) => !drop.has(i)); }
  if (mode === 'extract') { const picked = parseRanges(pagesText, srcSigs.length); return picked.length ? picked : all; }
  return all;
}
function expectedRotations(srcSigs, degreesText) {
  const raw = degreesText === '' ? null : Number(degreesText);
  const d = Number.isFinite(raw) ? Math.round(raw) : 90;
  return srcSigs.map((sig) => {
    const m = /^(.+?)@(-?\d+)#(.+)$/.exec(sig);
    const angle = ((Number(m[2]) + (raw === null ? 0 : d)) % 360 + 360) % 360;
    return `${m[1]}@${angle}#${m[3]}`;
  });
}

const textextract = async (bytes) => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, stopAtErrors: true });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
  }
  await task.destroy();
  return pages;
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleEvents.push({ label: currentLabel, kind: `console.${m.type()}`, text: m.text().slice(0, 300) }); });
page.on('pageerror', (e) => consoleEvents.push({ label: currentLabel, kind: 'pageerror', text: String(e).slice(0, 300) }));
page.on('requestfailed', (r) => consoleEvents.push({ label: currentLabel, kind: 'requestfailed', text: `${r.url().slice(0, 160)} ${r.failure()?.errorText ?? ''}` }));

async function runCase(c) {
  currentLabel = c.label;
  const eventsStart = consoleEvents.length;
  await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
  if (c.file) {
    await page.locator('input[data-wb-file]').setInputFiles(path.join(CORPUS, c.file));
    await page.waitForFunction(() => (document.querySelector('[data-wb-file-label]')?.textContent ?? '').trim().length > 0, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  if (c.clearFirst) {
    await page.locator('[data-wb-clear]:visible').first().click();
    await page.waitForTimeout(200);
  }
  if (c.mode) await page.locator('[name=mode]').selectOption(c.mode);
  if (c.degrees !== undefined) await page.locator('[name=degrees]').fill(c.degrees);
  if (c.pages !== undefined) await page.locator('[name=pages]').fill(c.pages);
  const runVisible = await page.locator('[data-wb-run]').isVisible().catch(() => false);
  if (!runVisible) {
    const record = { ...c, runVisible: false, error: '', meta: '', downloads: [], verify: null, consoleEvents: [] };
    results.push(record);
    log(`${c.label.padEnd(46)} run button hidden - nothing to do`);
    return record;
  }
  const started = Date.now();
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return Boolean((err && err.textContent.trim()) || (meta && !meta.hidden && meta.textContent.trim()) || dl);
  }, null, { timeout: 30000 }).catch(() => {});
  const elapsed = Date.now() - started;

  const ui = await page.evaluate(async () => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const anchors = [...document.querySelectorAll('[data-wb-actions] a[download]')];
    const downloads = [];
    for (const a of anchors) {
      const buf = await (await fetch(a.href)).arrayBuffer();
      const arr = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < arr.length; i += 0x8000) binary += String.fromCharCode(...arr.subarray(i, i + 0x8000));
      downloads.push({ name: a.download, size: arr.length, b64: btoa(binary) });
    }
    return {
      error: err ? err.textContent.trim() : '',
      meta: meta && !meta.hidden ? meta.textContent.trim() : '',
      downloads,
      runVisible: Boolean(document.querySelector('[data-wb-run]')?.offsetParent),
      fileLabel: document.querySelector('[data-wb-file-label]')?.textContent?.trim() ?? '',
    };
  });

  const record = { ...c, elapsed, error: ui.error, meta: ui.meta, runVisible: ui.runVisible, fileLabel: ui.fileLabel, downloads: ui.downloads.map((d) => ({ name: d.name, size: d.size })), verify: null, consoleEvents: consoleEvents.slice(eventsStart) };

  if (ui.downloads.length) {
    const dl = ui.downloads[0];
    const bytes = Buffer.from(dl.b64, 'base64');
    fs.writeFileSync(path.join(OUT, `out-${c.label.replace(/[^a-z0-9-]+/gi, '_')}.pdf`), bytes);
    try {
      const srcBytes = fs.readFileSync(path.join(CORPUS, c.file));
      const srcSigs = await signatures(srcBytes);
      const outSigs = await signatures(bytes);
      const expected = c.mode === 'rotate' || !c.mode
        ? expectedRotations(srcSigs, c.degrees === undefined ? '90' : c.degrees)
        : expectedOrder(srcSigs, c.mode, c.pages).map((i) => srcSigs[i]);
      const matches = JSON.stringify(outSigs) === JSON.stringify(expected);
      let textCheck = null;
      let srcText = null;
      let srcErr = null;
      try { srcText = await textextract(srcBytes); } catch (e) { srcErr = String(e).slice(0, 200); }
      try {
        const outText = await textextract(bytes);
        if (srcText) {
          const expectedText = c.mode === 'reverse' ? [...srcText].reverse()
            : c.mode === 'delete' || c.mode === 'extract' ? expectedOrder(srcText.map((_, i) => i), c.mode, c.pages).map((i) => srcText[i])
              : srcText;
          textCheck = { expectedPages: expectedText.length, actualPages: outText.length, match: JSON.stringify(expectedText) === JSON.stringify(outText), actual: outText.map((t) => t.slice(0, 60)) };
        } else {
          textCheck = { sourceThrew: srcErr, actualPages: outText.length, actual: outText.map((t) => t.slice(0, 60)) };
        }
      } catch (e) {
        textCheck = { sourceThrew: srcErr, outputThrew: String(e).slice(0, 200) };
      }
      record.verify = { outPages: outSigs.length, expectedPages: expected.length, structureMatch: matches, outSigs, expected, textCheck };
    } catch (e) {
      record.verify = { threw: String(e).slice(0, 300) };
    }
  }
  results.push(record);
  fs.writeFileSync(path.join(OUT, 'results.partial.json'), JSON.stringify({ results, consoleEvents }, null, 2));
  const tc = record.verify?.textCheck;
  const textNote = tc ? (tc.match ? ' text-ok' : tc.sourceThrew ? ' text-source-locked' : tc.outputThrew ? ' TEXT-OUTPUT-THREW' : ' TEXT-MISMATCH') : '';
  const status = record.error ? `ERROR "${record.error.slice(0, 80)}"`
    : record.verify ? (record.verify.structureMatch ? 'ok' : 'MISMATCH') + textNote
      : 'no-output';
  log(`${c.label.padEnd(46)} ${String(elapsed).padStart(5)}ms  ${record.meta || status}${record.error ? '  :: ' + record.error.slice(0, 120) : ''}${record.verify && !record.verify.structureMatch ? '  STRUCT-MISMATCH' : ''}${textNote}`);
  return record;
}

const safeRun = async (c) => {
  try { return await runCase(c); } catch (e) {
    currentLabel = c.label;
    const rec = { ...c, error: `SCRIPT: ${String(e.message ?? e).split('\n')[0].slice(0, 200)}`, meta: '', downloads: [], verify: null, consoleEvents: [] };
    results.push(rec);
    log(`${c.label.padEnd(46)} SCRIPT-ERROR ${rec.error}`);
    return rec;
  }
};

// 1. Every corpus PDF, default rotate 90.
const pdfFiles = fs.readdirSync(CORPUS).filter((f) => f.toLowerCase().endsWith('.pdf')).sort();
for (const f of pdfFiles) await safeRun({ label: `rotate90:${f}`, file: f });

// 2. Reverse on representative files.
for (const f of ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'twelve-pages.pdf', 'protected.pdf']) {
  await safeRun({ label: `reverse:${f}`, file: f, mode: 'reverse' });
}

// 3. Rotate edge angles.
for (const d of ['-90', '180', '270', '360', '0', '450', '45', '']) {
  await safeRun({ label: `rotate:${d === '' ? 'empty' : d}:simple-3p`, file: 'simple-3p.pdf', mode: 'rotate', degrees: d });
}
await safeRun({ label: 'rotate:-90:rotated', file: 'rotated.pdf', mode: 'rotate', degrees: '-90' });

// 4. Delete edge inputs on simple-3p.
for (const p of ['', '2', '1-3', '1-10000000000', 'abc', '0', '99', '3-1', '2,2,2']) {
  await safeRun({ label: `delete:${p === '' ? 'empty' : p}`, file: 'simple-3p.pdf', mode: 'delete', pages: p });
}

// 5. Extract edge inputs on simple-3p.
for (const p of ['', '2', '1-10000000000', 'abc', '999', '3-1', '1,,2', '2，3']) {
  await safeRun({ label: `extract:${p === '' ? 'empty' : p}`, file: 'simple-3p.pdf', mode: 'extract', pages: p });
}

// 6. Larger docs.
await safeRun({ label: 'delete:6-12:twelve', file: 'twelve-pages.pdf', mode: 'delete', pages: '6-12' });
await safeRun({ label: 'extract:10-12:twelve', file: 'twelve-pages.pdf', mode: 'extract', pages: '10-12' });
await safeRun({ label: 'extract:1-1e10:sixty', file: 'sixty-pages.pdf', mode: 'extract', pages: '1-10000000000' });
await safeRun({ label: 'delete:1-100:sixty', file: 'sixty-pages.pdf', mode: 'delete', pages: '1-100' });

// 7. Rotated pages extraction.
await safeRun({ label: 'extract:2-3:rotated', file: 'rotated.pdf', mode: 'extract', pages: '2-3' });

// 8. No file / clear selection.
await safeRun({ label: 'nofile:run', file: null });
await safeRun({ label: 'clear:then-run', file: 'simple-3p.pdf', clearFirst: true });

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, consoleEvents }, null, 2));
fs.writeFileSync(path.join(OUT, 'audit.log'), logLines.join('\n'));

log('\nCONSOLE/PAGEERROR/REQFAIL (unique):');
const seen = new Set();
for (const e of consoleEvents) {
  const k = `${e.kind}|${e.text}`;
  if (seen.has(k)) continue;
  seen.add(k);
  log(`  [${e.label}] ${e.kind}: ${e.text}`);
}
await browser.close();
