import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, PDFName, PDFDict, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/flatten-pdf';
const DL = path.join(OUT, 'downloads');
fs.mkdirSync(DL, { recursive: true });

const results = [];
const record = (r) => { results.push(r); console.log(JSON.stringify(r)); };
const slug = (s) => s.replace(/[^a-z0-9.-]+/gi, '_');

async function sourcePageCount(file) {
  try {
    const doc = await PDFDocument.load(fs.readFileSync(file), { ignoreEncryption: true });
    return doc.getPageCount();
  } catch { return null; }
}

async function verify(bytes, { mode, srcPages, srcSizes }) {
  const checks = [];
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
    checks.push(['pdf-lib loads', true]);
  } catch (e) {
    return { ok: false, checks: [['pdf-lib loads', false, e.message]] };
  }
  const pages = doc.getPageCount();
  checks.push(['page count kept', srcPages == null || pages === srcPages, `${pages} vs ${srcPages}`]);
  const acro = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  checks.push(['no AcroForm', acro === undefined]);
  // page sizes
  let sizeOk = true; const sizeDetail = [];
  doc.getPages().forEach((p, i) => {
    const s = p.getSize();
    sizeDetail.push(`${Math.round(s.width)}x${Math.round(s.height)}`);
    if (srcSizes && srcSizes[i] && (Math.abs(s.width - srcSizes[i].width) > 1.5 || Math.abs(s.height - srcSizes[i].height) > 1.5)) sizeOk = false;
  });
  checks.push([`page sizes kept (${sizeDetail.join(',')})`, sizeOk]);
  // pdfjs read: annotation subtypes, widget presence, text, field objects
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false });
  try {
    const jdoc = await task.promise;
    const anns = [];
    let text = '';
    for (let i = 1; i <= jdoc.numPages; i++) {
      const page = await jdoc.getPage(i);
      const as = await page.getAnnotations();
      anns.push(...as.map((a) => a.subtype));
      const tc = await page.getTextContent();
      text += tc.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' ') + ' ';
    }
    const fields = await jdoc.getFieldObjects();
    checks.push(['pdfjs page count', jdoc.numPages === pages, `${jdoc.numPages}`]);
    checks.push(['no Widget annotations', !anns.includes('Widget'), anns.join(',') || '(none)']);
    checks.push(['no form field objects', fields == null, fields ? Object.keys(fields).join(',') : 'null']);
    return { ok: checks.every((c) => c[1]), checks, text: text.slice(0, 400), annotations: anns };
  } finally {
    await task.destroy();
  }
}

const consoleIssues = [];
const attach = (page, tag) => {
  page.on('pageerror', (e) => consoleIssues.push({ tag, kind: 'pageerror', text: String(e) }));
  page.on('console', (m) => { if (m.type() === 'error') consoleIssues.push({ tag, kind: 'console', text: m.text() }); });
  page.on('requestfailed', (r) => consoleIssues.push({ tag, kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText}` }));
};

async function runCase(browser, { file, mode, viewport = { width: 1440, height: 1000 }, route = '/app/flatten-pdf/' }) {
  const name = `${path.basename(file)}__${mode}`;
  const tag = name;
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const issues = [];
  page.on('pageerror', (e) => issues.push({ kind: 'pageerror', text: String(e) }));
  page.on('console', (m) => { if (m.type() === 'error') issues.push({ kind: 'console', text: m.text() }); });
  page.on('requestfailed', (r) => issues.push({ kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText}` }));
  const r = { case: name, file, mode, route, viewport, status: null, error: null, note: null, download: null, verify: null, issues };
  try {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await page.setInputFiles('input[data-file]', file);
    // workspace appears; choose mode
    const modeInput = page.locator(`input[name="mode"][value="${mode}"]`);
    const shown = await modeInput.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
    if (!shown) {
      r.status = 'file-rejected';
      r.error = (await page.locator('[data-group-error]').first().textContent().catch(() => ''))?.trim() || null;
      await context.close();
      record(r);
      return r;
    }
    await modeInput.check({ force: true });
    const run = page.locator('button[data-run]');
    await run.waitFor({ state: 'visible', timeout: 15000 });
    if (await run.isDisabled()) { r.status = 'run-disabled'; }
    else {
      await run.click();
      // wait for result or error
      const outcome = await Promise.race([
        page.locator('[data-results]').waitFor({ state: 'visible', timeout: 180000 }).then(() => 'result'),
        page.locator('[data-error]').waitFor({ state: 'visible', timeout: 180000 }).then(() => 'error'),
      ]).catch(() => 'timeout');
      r.outcome = outcome;
      if (outcome === 'result') {
        r.status = 'success';
        r.note = (await page.locator('.result-note').first().textContent().catch(() => ''))?.trim();
        const link = page.getByRole('link', { name: /Download PDF/ }).first();
        await link.waitFor({ state: 'visible', timeout: 30000 });
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), link.click()]);
        const dest = path.join(DL, `${slug(name)}__${download.suggestedFilename()}`);
        await download.saveAs(dest);
        r.download = dest;
        r.downloadName = download.suggestedFilename();
        const bytes = fs.readFileSync(dest);
        const srcPages = await sourcePageCount(file);
        let srcSizes = null;
        try { srcSizes = (await PDFDocument.load(fs.readFileSync(file), { ignoreEncryption: true })).getPages().map((p) => p.getSize()); } catch {}
        r.verify = await verify(bytes, { mode, srcPages, srcSizes });
      } else if (outcome === 'error') {
        r.status = 'error-message';
        r.error = (await page.locator('[data-error]').first().textContent())?.trim();
      } else {
        r.status = 'timeout';
        await page.screenshot({ path: path.join(OUT, `timeout-${slug(name)}.png`), fullPage: true });
      }
    }
  } catch (e) {
    r.status = 'exception';
    r.exception = String(e);
    try { await page.screenshot({ path: path.join(OUT, `exception-${slug(name)}.png`), fullPage: true }); } catch {}
  }
  await context.close();
  record(r);
  return r;
}

const only = process.argv[2];
const browser = await chromium.launch();
try {
  const corpus = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.pdf')).sort();
  const files = corpus.map((f) => path.join(CORPUS, f));
  // extras
  const extras = fs.existsSync(path.join(OUT, 'fixtures')) ? fs.readdirSync(path.join(OUT, 'fixtures')).filter((f) => f.endsWith('.pdf')).sort().map((f) => path.join(OUT, 'fixtures', f)) : [];
  const all = [...files, ...extras];
  for (const file of all) {
    for (const mode of ['form', 'image']) {
      if (only && !`${path.basename(file)}__${mode}`.includes(only)) continue;
      await runCase(browser, { file, mode });
    }
  }
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
}
