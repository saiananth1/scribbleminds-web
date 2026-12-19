import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-remove-metadata';

const browser = await chromium.launch();

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  return { ctx, page, logs };
}

async function pdfTextAndXObjects(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), disableWorker: true });
  const doc = await task.promise;
  try {
    const texts = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      texts.push(content.items.map((x) => ('str' in x ? x.str : '')).join(' ').replace(/\s+/g, ' ').trim());
    }
    return texts;
  } finally {
    await task.destroy();
  }
}

function xobjectCounts(doc) {
  return doc.getPages().map((p) => {
    try {
      const res = p.node.Resources();
      const xo = res?.lookup(PDFName.of('XObject'));
      return xo && typeof xo.size === 'function' ? xo.size() : 0;
    } catch { return -1; }
  });
}

const META_KEYS = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'];

async function inspectDownload(bytes, srcBytes, srcFile) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true, updateMetadata: false });
  const meta = {
    title: doc.getTitle(), author: doc.getAuthor(), subject: doc.getSubject(),
    keywords: doc.getKeywords(), creator: doc.getCreator(), producer: doc.getProducer(),
  };
  const leftover = Object.entries(meta).filter(([, v]) => v != null && String(v).trim() !== '');
  let textMatch = null;
  let srcTexts = null;
  try {
    const outTexts = await pdfTextAndXObjects(bytes);
    srcTexts = await pdfTextAndXObjects(srcBytes);
    textMatch = JSON.stringify(outTexts) === JSON.stringify(srcTexts);
  } catch (e) { textMatch = `extract-error: ${String(e).slice(0, 80)}`; }
  const srcSizes = srcDoc.getPages().map((p) => p.getSize());
  const outSizes = doc.getPages().map((p) => p.getSize());
  const sizeMatch = JSON.stringify(srcSizes.map((s) => [Math.round(s.width), Math.round(s.height)])) === JSON.stringify(outSizes.map((s) => [Math.round(s.width), Math.round(s.height)]));
  const rotMatch = JSON.stringify(srcDoc.getPages().map((p) => p.getRotation().angle)) === JSON.stringify(doc.getPages().map((p) => p.getRotation().angle));
  const xobjMatch = JSON.stringify(xobjectCounts(srcDoc)) === JSON.stringify(xobjectCounts(doc));
  const raw = Buffer.from(bytes).toString('latin1');
  const srcRaw = Buffer.from(srcBytes).toString('latin1');
  const hasXmp = /<x:xmpmeta|<rdf:RDF/.test(raw);
  // Does any distinctive source metadata string survive in the output?
  const survived = [];
  for (const [k, v] of Object.entries({ title: srcDoc.getTitle(), author: srcDoc.getAuthor(), subject: srcDoc.getSubject(), creator: srcDoc.getCreator() })) {
    if (v && String(v).length > 3 && raw.includes(String(v))) survived.push(`${k}=${String(v).slice(0, 40)}`);
  }
  return {
    pages: { src: srcDoc.getPageCount(), out: doc.getPageCount() },
    meta, leftoverMeta: leftover.map(([k]) => k), hasXmp, survivedStrings: survived,
    textMatch, sizeMatch, rotMatch, xobjMatch,
    srcEncrypted: srcDoc.isEncrypted,
  };
}

async function runOn(page, logs, url, file, { screenshot } = {}) {
  logs.length = 0;
  await page.goto(url);
  await page.waitForTimeout(300);
  const initial = {
    runVisible: await page.locator('[data-wb-run]:visible').count(),
    resetVisible: await page.getByRole('button', { name: 'Reset tool' }).isVisible().catch(() => false),
    uploadAgainVisible: await page.getByRole('button', { name: 'Upload again' }).isVisible().catch(() => false),
  };
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(900);
  const afterSelect = { runVisible: await page.locator('[data-wb-run]:visible').count() };
  await page.locator('[data-wb-run]:visible').first().click();
  const started = Date.now();
  let outcome = 'timeout';
  try {
    outcome = await Promise.race([
      page.waitForSelector('a[download]', { timeout: 20000 }).then(() => 'download'),
      page.waitForSelector('[data-wb-error]:visible', { timeout: 20000 }).then(() => 'error'),
    ]);
  } catch { outcome = 'timeout'; }
  await page.waitForTimeout(600);
  const errorText = await page.locator('[data-wb-error]').first().innerText().catch(() => '');
  const metaText = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  const statusText = await page.locator('[data-wb-status]').first().innerText().catch(() => '');
  const post = {
    resetVisible: await page.getByRole('button', { name: 'Reset tool' }).isVisible().catch(() => false),
    uploadAgainVisible: await page.getByRole('button', { name: 'Upload again' }).isVisible().catch(() => false),
  };
  let download = null;
  const link = page.locator('a[download]').first();
  if (outcome === 'download' && await link.count()) {
    const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
    download = { filename: d.suggestedFilename(), bytes: await readFile(await d.path()) };
  }
  if (screenshot) await page.screenshot({ path: `${OUT}/${screenshot}`, fullPage: true });
  return { initial, afterSelect, outcome, errorText: errorText.trim(), metaText: metaText.trim(), statusText: statusText.trim(), post, download, ms: Date.now() - started, logs: [...logs] };
}

await mkdir(OUT, { recursive: true });
const results = [];
const { page, logs } = await newPage({ width: 1440, height: 1000 });
const URL_APP = `${BASE}/app/pdf-remove-metadata/`;
const corpus = (await import('node:fs')).readdirSync(CORPUS).filter((n) => n.endsWith('.pdf')).sort();
for (const name of corpus) {
  const file = `${CORPUS}/${name}`;
  const r = await runOn(page, logs, URL_APP, file);
  const rec = { name, outcome: r.outcome, errorText: r.errorText, metaText: r.metaText, ms: r.ms, logs: r.logs, initial: r.initial, post: r.post };
  if (r.download) {
    const srcBytes = await readFile(file);
    try {
      Object.assign(rec, { file: r.download.filename, size: r.download.bytes.length, ...(await inspectDownload(r.download.bytes, srcBytes, file)) });
    } catch (e) {
      rec.downloadLoadError = String(e).slice(0, 200);
      rec.file = r.download.filename;
      rec.size = r.download.bytes.length;
    }
    await writeFile(`${OUT}/download-${name}`, r.download.bytes);
  }
  results.push(rec);
  console.log(JSON.stringify(rec));
}

// ---- invalid input: non-pdf named .txt through the file input ----
const rTxt = await runOn(page, logs, URL_APP, '.scratch/pdf-edge-corpus/files/unicode.txt');
console.log(JSON.stringify({ name: 'unicode.txt-as-input', ...rTxt, download: rTxt.download ? rTxt.download.filename : null, logs: rTxt.logs }));

// ---- controls: upload again / reset after a successful run ----
await page.goto(URL_APP);
await page.waitForTimeout(300);
await page.locator('input[type=file]').first().setInputFiles(`${CORPUS}/one-page.pdf`);
await page.waitForTimeout(800);
await page.locator('[data-wb-run]:visible').first().click();
await page.waitForSelector('a[download]', { timeout: 20000 });
const ctrl = {};
ctrl.resetVisibleAfterRun = await page.getByRole('button', { name: 'Reset tool' }).isVisible().catch(() => false);
ctrl.uploadAgainVisibleAfterRun = await page.getByRole('button', { name: 'Upload again' }).isVisible().catch(() => false);
ctrl.downloadVisible = await page.locator('a[download]').first().isVisible().catch(() => false);
if (ctrl.uploadAgainVisibleAfterRun) {
  await page.getByRole('button', { name: 'Upload again' }).click();
  await page.waitForTimeout(500);
  ctrl.afterUploadAgain = {
    fileInputValue: await page.locator('input[type=file]').first().inputValue().catch(() => 'n/a'),
    downloadCount: await page.locator('a[download]').count(),
    runVisible: await page.locator('[data-wb-run]:visible').count(),
  };
  await page.locator('input[type=file]').first().setInputFiles(`${CORPUS}/two-wrong.pdf`.replace('two-wrong.pdf', 'tables.pdf'));
  await page.waitForTimeout(800);
  ctrl.afterUploadAgain.runVisibleAfterReselect = await page.locator('[data-wb-run]:visible').count();
  await page.locator('[data-wb-run]:visible').first().click();
  await page.waitForSelector('a[download]', { timeout: 20000 });
  ctrl.afterUploadAgain.secondDownload = await page.locator('a[download]').first().innerText().catch(() => '');
}
if (ctrl.resetVisibleAfterRun) {
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await page.waitForTimeout(600);
  ctrl.afterReset = {
    downloadCount: await page.locator('a[download]').count(),
    runVisible: await page.locator('[data-wb-run]:visible').count(),
    fileInputValue: await page.locator('input[type=file]').first().inputValue().catch(() => 'n/a'),
  };
}
console.log('CONTROLS ' + JSON.stringify(ctrl));

// ---- landing route run ----
const landing = await runOn(page, logs, `${BASE}/pdf-tools/pdf-remove-metadata/`, `${CORPUS}/twelve-pages.pdf`);
console.log('LANDING ' + JSON.stringify({ outcome: landing.outcome, errorText: landing.errorText, metaText: landing.metaText, file: landing.download?.filename, size: landing.download?.bytes.length, logs: landing.logs }));

// ---- layout overflow at both viewports for both routes ----
async function layoutCheck(viewport, url, shot, afterRunFile) {
  const { ctx, page: p, logs: l } = await newPage(viewport);
  await p.goto(url);
  await p.waitForTimeout(700);
  const measure = async () => p.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), right: Math.round(r.right), left: Math.round(r.left), text: (el.innerText || '').trim().slice(0, 40) });
        if (offenders.length > 8) break;
      }
    }
    return { innerWidth: vw, scrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, offenders };
  });
  const before = await measure();
  let after = null;
  if (afterRunFile) {
    await p.locator('input[type=file]').first().setInputFiles(afterRunFile);
    await p.waitForTimeout(800);
    await p.locator('[data-wb-run]:visible').first().click();
    await p.waitForSelector('a[download]', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(500);
    after = await measure();
  }
  await p.screenshot({ path: `${OUT}/${shot}`, fullPage: true });
  await ctx.close();
  return { viewport, url, before, after, logs: l };
}
for (const [vw, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  for (const [route, url] of [['landing', `${BASE}/pdf-tools/pdf-remove-metadata/`], ['app', `${BASE}/app/pdf-remove-metadata/`]]) {
    const res = await layoutCheck(vp, url, `layout-${route}-${vw}.png`, `${CORPUS}/simple-3p.pdf`);
    console.log(`LAYOUT ${route}-${vw} ` + JSON.stringify({ before: res.before, after: res.after, logs: res.logs }));
  }
}

await browser.close();
