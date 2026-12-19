// Full corpus conversion audit for pdf-to-pdfa through the real /app/ workspace.
// Desktop pass over every corpus PDF, then invalid inputs, then a mobile pass.
import { chromium } from 'playwright';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFStream } from 'pdf-lib';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = new URL('./', import.meta.url).pathname;
await mkdir(OUT + 'downloads', { recursive: true });
await mkdir(OUT + 'shots', { recursive: true });

const corpusPdfs = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'protected.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf',
];

function readableText(bytes) {
  const raw = bytes.toString('latin1');
  const parts = [raw];
  let cursor = 0;
  for (;;) {
    const start = raw.indexOf('stream', cursor);
    if (start < 0) break;
    const dataStart = start + 'stream'.length + (raw.startsWith('\r\n', start + 6) ? 2 : 1);
    const end = raw.indexOf('endstream', dataStart);
    if (end < 0) break;
    const segment = bytes.subarray(dataStart, end);
    if (segment.length > 0 && segment.length <= 4 * 1024 * 1024) {
      try { parts.push(inflateSync(segment).toString('latin1')); } catch { /* not flate */ }
    }
    cursor = end + 'endstream'.length;
  }
  return parts.join('\n');
}

function fontNames(doc) {
  const names = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && object.get(PDFName.of('Type')) === PDFName.of('Font')) {
      const base = object.lookup(PDFName.of('BaseFont'));
      if (base) names.push(String(base));
    }
  }
  return names;
}

async function inspectDownload(path, sourcePath) {
  const bytes = await readFile(path);
  const info = { bytes: bytes.length, header: bytes.subarray(0, 8).toString('latin1'), errors: [] };
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    info.pageCount = doc.getPageCount();
    info.fonts = [...new Set(fontNames(doc))];
    const source = await PDFDocument.load(await readFile(sourcePath));
    info.sourcePageCount = source.getPageCount();
    if (info.pageCount !== info.sourcePageCount) info.errors.push(`page count ${info.pageCount} != source ${info.sourcePageCount}`);
    const text = readableText(bytes);
    if (!text.includes('OutputIntents')) info.errors.push('missing OutputIntents');
    if (!/pdfaid:part(?:\s*=\s*["']2["']|\s*>\s*2\s*<)/.test(text)) info.errors.push('missing pdfaid:part=2');
    if (!/pdfaid:conformance(?:\s*=\s*["']B["']|\s*>\s*B\s*<)/.test(text)) info.errors.push('missing pdfaid:conformance=B');
  } catch (error) {
    info.errors.push(`pdf-lib load failed: ${error.message}`);
  }
  return info;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
let consoleLog = [];
page.on('pageerror', (e) => consoleLog.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') consoleLog.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => {
  const url = r.url();
  if (!url.startsWith('blob:') && !url.startsWith('data:')) consoleLog.push(`requestfailed: ${url} ${r.failure()?.errorText}`);
});

await page.goto(BASE + '/app/pdf-to-pdfa/', { waitUntil: 'networkidle' });

const results = [];

async function captureState(tag, file) {
  const state = await page.evaluate(() => {
    const summary = document.querySelector('.form-error[data-visible]');
    const err = summary?.querySelector('[data-error]');
    const status = document.querySelector('[data-status]');
    const groupError = document.querySelector('[data-group-error]');
    const link = document.querySelector('[data-results] a[download]');
    const workspace = document.querySelector('[data-generic-workspace]');
    const read = (el) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { text: el.textContent.trim().slice(0, 500), color: cs.color, background: cs.backgroundColor, borderLeft: cs.borderInlineStartColor || cs.borderLeftColor, role: el.getAttribute('role') };
    };
    return {
      errorSummary: summary ? { ...read(summary), messageRole: summary.querySelector('[data-error]')?.getAttribute('role') } : null,
      errorText: err?.textContent.trim() ?? '',
      status: status?.textContent.trim() ?? '',
      groupError: groupError?.textContent.trim() ?? '',
      download: link ? { label: link.getAttribute('aria-label'), filename: link.getAttribute('download') } : null,
      workspaceVisible: Boolean(workspace && !workspace.hidden),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  await page.screenshot({ path: `${OUT}shots/${tag}.png`, fullPage: false });
  return state;
}

async function runFile(tag, filePath, { payload, waitDownload = true } = {}) {
  consoleLog = [];
  const input = page.locator('[data-file]');
  if (payload) await input.setInputFiles(payload);
  else await input.setInputFiles(filePath);
  await page.locator('form[data-browser-tool] [data-run]').first().click();
  const start = Date.now();
  let outcome = 'none';
  try {
    await page.waitForFunction(() => {
      const link = document.querySelector('[data-results] a[download]');
      if (link && link.offsetParent !== null) return 'download';
      const err = document.querySelector('.form-error[data-visible] [data-error]');
      if (err && err.textContent.trim()) return 'error';
      const group = document.querySelector('[data-group-error]');
      if (group && group.textContent.trim() && !document.querySelector('[data-generic-workspace]:not([hidden])')) return 'refused';
      return false;
    }, null, { timeout: 300_000, polling: 500 });
    const state = await page.evaluate(() => {
      const link = document.querySelector('[data-results] a[download]');
      if (link && link.offsetParent !== null) return 'download';
      const err = document.querySelector('.form-error[data-visible] [data-error]');
      if (err && err.textContent.trim()) return 'error';
      return 'refused';
    });
    outcome = state;
    await page.waitForTimeout(400);
  } catch {
    outcome = 'timeout';
  }
  const seconds = Math.round((Date.now() - start) / 1000);
  const state = await captureState(tag, filePath);
  const record = { tag, file: filePath?.split('/').pop() ?? tag, outcome, seconds, state, console: [...consoleLog] };
  if (outcome === 'download' && waitDownload) {
    try {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30_000 }),
        page.locator('[data-results] a[download]').first().click(),
      ]);
      const suggested = download.suggestedFilename();
      const savePath = `${OUT}downloads/${tag}-${suggested}`;
      await download.saveAs(savePath);
      record.download = { suggested, savePath, ...(await inspectDownload(savePath, filePath)) };
    } catch (error) {
      record.downloadError = String(error);
    }
  }
  results.push(record);
  console.log(`[${tag}] ${outcome} in ${seconds}s${record.download ? ` pages=${record.download.pageCount}/${record.download.sourcePageCount} size=${record.download.bytes} errs=${record.download.errors.join('; ') || 'none'}` : ''} status="${state.status}" error="${state.errorText.slice(0, 160)}" group="${state.groupError.slice(0, 100)}"${record.console.length ? ` console=${record.console.join(' | ')}` : ''}`);
  await writeFile(OUT + 'results.json', JSON.stringify(results, null, 2));
  return record;
}

for (const name of corpusPdfs) {
  if (process.env.ONLY && !name.startsWith(process.env.ONLY)) continue;
  await runFile(name.replace(/\.pdf$/, ''), `${CORPUS}/${name}`);
}

if (process.env.ONLY) {
  await browser.close();
  console.log('DONE (smoke)');
  process.exit(0);
}

// Wrong type through the real picker path (payload because the file is .txt).
await runFile('wrong-type', null, { payload: { name: 'unicode.txt', mimeType: 'text/plain', buffer: await readFile(`${CORPUS}/unicode.txt`) } });
// Oversize (11 MB) refused at pick time.
await runFile('oversize', null, { payload: { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(11 * 1024 * 1024, 0) } });

// Mobile viewport pass on a converted result (same page, engine stays loaded).
await page.setViewportSize({ width: 390, height: 844 });
await runFile('mobile-one-page', `${CORPUS}/one-page.pdf`);

// Landing route parity on one file.
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(BASE + '/pdf-tools/pdf-to-pdfa/', { waitUntil: 'networkidle' });
await runFile('landing-one-page', `${CORPUS}/one-page.pdf`);

await browser.close();
console.log('DONE');
