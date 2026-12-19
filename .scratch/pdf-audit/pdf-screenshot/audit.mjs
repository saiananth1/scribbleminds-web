import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFNumber, rgb } from 'pdf-lib';
import sharp from 'sharp';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';
const dlDir = `${outDir}/downloads`;
await mkdir(dlDir, { recursive: true });

const DEFAULTS = { page: 1, scale: 2, x: 0, y: 0, width: 100, height: 100 };
const full = (v) => ({ ...DEFAULTS, ...v });

const results = [];
const globalLogs = [];
let caseSeq = 0;
let state = { ...DEFAULTS };

// ---------- expected geometry (independent of the tool's code) ----------
const pageCache = new Map();
async function pageInfo(file, pageNumber) {
  const key = `${file}#${pageNumber}`;
  if (pageCache.has(key)) return pageCache.get(key);
  const doc = await PDFDocument.load(await readFile(`${corpus}/${file}`), { ignoreEncryption: true });
  const pages = doc.getPages();
  const p = pages[Math.max(0, Math.min(pages.length - 1, pageNumber - 1))];
  const box = p.node.has(PDFName.of('CropBox')) ? p.getCropBox() : p.getMediaBox();
  const rot = ((p.getRotation().angle % 360) + 360) % 360;
  const uuObj = p.node.lookup(PDFName.of('UserUnit'));
  const uu = uuObj instanceof PDFNumber ? uuObj.value : 1;
  let w = box.width * uu, h = box.height * uu;
  if (rot === 90 || rot === 270) [w, h] = [h, w];
  const info = { pageCount: pages.length, w, h, rot };
  pageCache.set(key, info);
  return info;
}
async function pageCountOf(file) {
  return (await pageInfo(file, 1)).pageCount;
}
async function expectedDims(file, values) {
  const v = {};
  for (const k of Object.keys(DEFAULTS)) {
    const raw = values[k];
    v[k] = raw === '' || raw === undefined || raw === null ? 0 : Number(raw);
    if (!Number.isFinite(v[k])) v[k] = 0;
  }
  const count = await pageCountOf(file);
  const pageNumber = Math.max(1, Math.min(count, Math.round(v.page)));
  const info = await pageInfo(file, pageNumber);
  const effScale = Math.min(Math.max(0.5, Math.min(4, v.scale)), 3000 / Math.max(info.w, info.h), Math.sqrt(24_000_000 / (info.w * info.h)));
  const srcW = Math.floor(info.w * effScale), srcH = Math.floor(info.h * effScale);
  const xPct = Math.max(0, Math.min(95, v.x)) / 100;
  const yPct = Math.max(0, Math.min(95, v.y)) / 100;
  const wPct = Math.max(1, Math.min(100 - xPct * 100, v.width)) / 100;
  const hPct = Math.max(1, Math.min(100 - yPct * 100, v.height)) / 100;
  return { page: pageNumber, srcW, srcH, effScale, cropW: Math.max(1, Math.round(srcW * wPct)), cropH: Math.max(1, Math.round(srcH * hPct)) };
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// ---------- browser ----------
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
let logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => { const t = r.failure()?.errorText; if (t !== 'net::ERR_ABORTED') logs.push(`requestfailed: ${r.url()} ${t}`); });

async function runCase({ id, file, values = {}, route = 'app', lenientClick = false }) {
  caseSeq += 1;
  const cid = id ?? `case-${caseSeq}`;
  const all = full(values);
  state = all;
  logs = [];
  const rec = { id: cid, file: file ?? null, values: all, route };
  try {
    if (file) await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/${file}`);
    for (const [k, v] of Object.entries(all)) await page.fill(`#wb-pdf-screenshot-${k}`, String(v));
    const invalidated = await page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const err = document.querySelector('[data-wb-error]');
      return (!meta || meta.hidden) && (!err || err.hidden);
    }, { timeout: 3000 }).then(() => true).catch(() => false);
    rec.invalidated = invalidated;
    await page.click('[data-wb-run]', lenientClick ? { timeout: 5000 } : {});
    await page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const err = document.querySelector('[data-wb-error]');
      return (meta && !meta.hidden) || (err && !err.hidden);
    }, { timeout: 90000 });
    const errHidden = await page.$eval('[data-wb-error]', (e) => e.hidden);
    rec.error = errHidden ? '' : (await page.textContent('[data-wb-error]'))?.trim() ?? '';
    const metaHidden = await page.$eval('[data-wb-meta]', (e) => e.hidden);
    rec.meta = metaHidden ? '' : (await page.textContent('[data-wb-meta]'))?.trim() ?? '';
    rec.status = (await page.textContent('[data-wb-status]'))?.trim() ?? '';
    const m = /Screenshot of page (\d+) \((\d+) × (\d+)\)/.exec(rec.meta);
    if (m) { rec.metaPage = Number(m[1]); rec.metaW = Number(m[2]); rec.metaH = Number(m[3]); }
    const link = page.locator('[data-wb-actions] a[download]');
    rec.downloads = await link.count();
    if (rec.downloads) {
      const dlPromise = page.waitForEvent('download', { timeout: 60000 });
      await link.first().click();
      const dl = await dlPromise;
      rec.downloadName = dl.suggestedFilename();
      const savePath = `${dlDir}/${cid}-${dl.suggestedFilename()}`;
      await dl.saveAs(savePath);
      rec.savePath = savePath;
      const buf = await readFile(savePath);
      const png = pngSize(buf);
      rec.pngW = png?.width; rec.pngH = png?.height;
      rec.pngBytes = buf.length;
    }
    const img = page.locator('[data-wb-output] img');
    if (await img.count()) {
      rec.previewNatural = await img.first().evaluate(async (el) => {
        if (!el.complete) await new Promise((r) => { el.onload = r; el.onerror = r; });
        return { w: el.naturalWidth, h: el.naturalHeight };
      });
    }
    if (!rec.error && file && !/protected|corrupt|zero-byte|not-a-pdf/.test(file)) {
      rec.expected = await expectedDims(file, all);
      rec.mismatch = [];
      if (rec.metaPage !== rec.expected.page) rec.mismatch.push(`page meta=${rec.metaPage} expected=${rec.expected.page}`);
      if (rec.metaW !== rec.expected.cropW || rec.metaH !== rec.expected.cropH) rec.mismatch.push(`meta dims=${rec.metaW}x${rec.metaH} expected=${rec.expected.cropW}x${rec.expected.cropH}`);
      if (rec.pngW !== rec.metaW || rec.pngH !== rec.metaH) rec.mismatch.push(`png dims=${rec.pngW}x${rec.pngH} meta=${rec.metaW}x${rec.metaH}`);
      if (rec.previewNatural && (rec.previewNatural.w !== rec.pngW || rec.previewNatural.h !== rec.pngH)) rec.mismatch.push(`preview dims=${rec.previewNatural.w}x${rec.previewNatural.h} png=${rec.pngW}x${rec.pngH}`);
      if (!rec.mismatch.length) delete rec.mismatch;
    }
  } catch (e) {
    rec.harnessError = e.message.split('\n')[0];
  }
  rec.logs = [...logs];
  globalLogs.push(...logs.map((l) => `${cid}: ${l}`));
  if (rec.mismatch || rec.harnessError || rec.error && !/protected|corrupt|zero-byte|not-a-pdf/.test(rec.file ?? '')) {
    rec.screenshot = `${outDir}/${cid}.png`;
    await page.screenshot({ path: rec.screenshot, fullPage: true }).catch(() => {});
  }
  results.push(rec);
  const brief = rec.error ? `ERROR "${rec.error}"` : rec.meta ? `${rec.meta} png=${rec.pngW}x${rec.pngH}` : rec.harnessError ? `HARNESS ${rec.harnessError}` : 'no output';
  console.log(`${cid}: file=${file ?? '-'} ${JSON.stringify(all)} -> ${brief}${rec.mismatch ? ` MISMATCH ${rec.mismatch.join('; ')}` : ''}${rec.logs.length ? ` logs=${rec.logs.length}` : ''}`);
  return rec;
}

await page.goto(base + '/app/pdf-screenshot/', { waitUntil: 'networkidle' });

// ---------- A. corpus ----------
const corpusFiles = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf',
  'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
];
for (const f of corpusFiles) await runCase({ id: `corpus-${f.replace(/\.pdf$/, '')}`, file: f });

// ---------- B. page / scale / offsets / width / height matrix ----------
const matrix = [
  { page: 0 }, { page: -3 }, { page: 999 }, { page: 1.5 }, { page: 2.6 }, { page: 1000000000 }, { page: '' },
  { scale: 0.5 }, { scale: 1 }, { scale: 4 }, { scale: 0 }, { scale: -1 }, { scale: 100 }, { scale: 0.1 }, { scale: 1.5 }, { scale: '' },
  { x: 10 }, { x: 50 }, { x: 95 }, { x: 100 }, { x: -20 }, { x: 33.3 }, { x: '' },
  { y: 10 }, { y: 95 }, { y: 100 }, { y: -5 }, { y: 44.4 },
  { width: 50 }, { width: 0 }, { width: -10 }, { width: 1000000000 }, { width: 25.5 }, { width: '' },
  { height: 50 }, { height: 0 }, { height: -10 }, { height: 1000000000 }, { height: 25.5 }, { height: '' },
  { x: 50, width: 100 }, { x: 95, width: 0 }, { x: 95, y: 95, width: 100, height: 100 },
  { x: 10, y: 10, width: 20, height: 20 },
  { x: 12.5, y: 7.5, width: 33.3, height: 66.6, scale: 1.7 },
];
for (const [i, values] of matrix.entries()) {
  await runCase({ id: `matrix-${String(i + 1).padStart(2, '0')}`, file: 'one-page.pdf', values });
}

// ---------- C. rotated pages ----------
for (const p of [1, 2, 3, 4]) {
  await runCase({ id: `rotated-p${p}-region`, file: 'rotated.pdf', values: { page: p, x: 10, y: 20, width: 40, height: 30 } });
}
for (const p of [2, 3, 4]) {
  await runCase({ id: `rotated-p${p}-full`, file: 'rotated.pdf', values: { page: p, width: 100, height: 100, scale: 2 } });
}

// ---------- D. mixed sizes ----------
for (const p of [1, 2, 3, 4, 5]) {
  await runCase({ id: `mixed-p${p}-region`, file: 'mixed-sizes.pdf', values: { page: p, x: 10, y: 20, width: 40, height: 30 } });
}
for (const p of [2, 4, 5]) {
  await runCase({ id: `mixed-p${p}-full`, file: 'mixed-sizes.pdf', values: { page: p, width: 100, height: 100, scale: 1.5 } });
}

// ---------- E. multi-page targets ----------
for (const [file, p] of [['simple-3p.pdf', 2], ['simple-3p.pdf', 3], ['twelve-pages.pdf', 12], ['sixty-pages.pdf', 60], ['blank-mixed.pdf', 4]]) {
  await runCase({ id: `page-${file.replace(/\.pdf$/, '')}-p${p}`, file, values: { page: p, x: 5, y: 5, width: 50, height: 50 } });
}

// ---------- F. landing route smoke run ----------
await page.goto(base + '/pdf-tools/pdf-screenshot/', { waitUntil: 'networkidle' });
await runCase({ id: 'landing-smoke', file: 'simple-3p.pdf', values: { page: 2, x: 10, y: 10, width: 50, height: 50 }, route: 'landing' });

await context.close();
await browser.close();

await writeFile(`${outDir}/audit-results.json`, JSON.stringify({ results, globalLogs }, null, 2));
console.log('\n===== SUMMARY =====');
const badFiles = /protected|corrupt|zero-byte|not-a-pdf/;
const issues = results.filter((r) => r.mismatch || r.harnessError || (r.error && !badFiles.test(r.file ?? '')) || (!r.error && badFiles.test(r.file ?? '')) || r.logs.length);
console.log('cases:', results.length, 'flagged:', issues.length);
for (const r of issues) console.log('FLAG', r.id, r.file, JSON.stringify(r.values), r.mismatch ?? r.harnessError ?? r.error ?? '', r.logs?.join(' | ') ?? '');
