import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-margins/out';
const MM = 72 / 25.4;

await mkdir(OUT, { recursive: true });

const results = [];
const record = (r) => { results.push(r); console.log(JSON.stringify(r)); };

const browser = await chromium.launch();

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  return { ctx, page, logs };
}

async function runTool(page, { file, margin, setMargin = true }) {
  await page.goto(`${BASE}/app/pdf-margins/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').first().waitFor({ timeout: 20000 });
  await page.locator('input[type=file]').first().setInputFiles(`${CORPUS}/${file}`);
  const input = page.locator('input[name=margin]');
  if (setMargin) {
    await input.fill(String(margin));
  }
  await page.locator('[data-wb-run]:visible').first().click();
  await page.waitForFunction(() => {
    const link = document.querySelector('a[download]');
    const err = document.querySelector('[data-wb-error]');
    return !!link || (!!err && !err.hidden && err.textContent.trim().length > 0);
  }, { timeout: 180000 });
  const errorText = await page.locator('[data-wb-error]:visible').innerText().catch(() => '');
  const meta = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  let bytes = null;
  let filename = null;
  const link = page.locator('a[download]').first();
  if (await link.count()) {
    filename = await link.getAttribute('download');
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    bytes = await readFile(await download.path());
    await writeFile(`${OUT}/${filename}`, bytes);
  }
  return { errorText: errorText.trim(), meta: meta.trim(), bytes, filename };
}

async function inspectPdf(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  return {
    pages: doc.getPageCount(),
    boxes: doc.getPages().map((p) => { const b = p.getMediaBox(); return { w: b.width, h: b.height, x: b.x, y: b.y, rot: p.getRotation().angle }; }),
    encrypted: doc.isEncrypted,
    fields: doc.getForm().getFields().length,
  };
}

function closeEnough(a, b, tol = 0.01) { return Math.abs(a - b) <= tol; }

async function checkCorpusFile(file) {
  const { ctx, page, logs } = await newPage({ width: 1440, height: 1000 });
  const r = { test: 'corpus', file, margin: 10 };
  try {
    const run = await runTool(page, { file, margin: 10 });
    Object.assign(r, { meta: run.meta, error: run.errorText, filename: run.filename });
    if (run.bytes) {
      const src = await PDFDocument.load(await readFile(`${CORPUS}/${file}`), { ignoreEncryption: true, updateMetadata: false })
        .then((d) => ({ pages: d.getPageCount(), boxes: d.getPages().map((p) => { const b = p.getMediaBox(); return { w: b.width, h: b.height, rot: p.getRotation().angle }; }) }));
      const out = await inspectPdf(run.bytes);
      r.srcPages = src.pages;
      r.outPages = out.pages;
      r.outEncrypted = out.encrypted;
      const expected = 10 * MM;
      r.pagesMatch = src.pages === out.pages;
      r.boxesMatch = src.boxes.every((b, i) => out.boxes[i] && closeEnough(out.boxes[i].w, b.w + 2 * expected) && closeEnough(out.boxes[i].h, b.h + 2 * expected));
      r.deltaPts = out.boxes.map((b, i) => [ +( (b.w - src.boxes[i].w) / 2 ).toFixed(2), +((b.h - src.boxes[i].h) / 2).toFixed(2) ]);
      r.rotLost = src.boxes.some((b, i) => b.rot !== 0 && out.boxes[i]?.rot !== b.rot);
      r.boxesSample = out.boxes.slice(0, 5);
    }
    r.logs = logs;
    r.ok = !!run.bytes || !!run.errorText;
    record(r);
  } catch (e) {
    r.failure = e.message;
    r.logs = logs;
    await page.screenshot({ path: `${OUT}/corpus-${file}.png` }).catch(() => {});
    record(r);
  } finally { await ctx.close(); }
}

async function checkMargin(file, margin, label, opts = {}) {
  const { ctx, page, logs } = await newPage({ width: 1440, height: 1000 });
  const r = { test: 'margin', file, margin: label ?? margin };
  try {
    const run = await runTool(page, { file, margin, ...opts });
    Object.assign(r, { meta: run.meta, error: run.errorText, filename: run.filename });
    if (run.bytes) {
      const src = await PDFDocument.load(await readFile(`${CORPUS}/${file}`), { ignoreEncryption: true, updateMetadata: false });
      const out = await inspectPdf(run.bytes);
      const pageCount = src.getPageCount();
      const effective = Math.max(0, Math.min(50, Number(margin)));
      const expected = (Number.isFinite(effective) ? effective : 0) * MM;
      r.expectedMarginPt = +expected.toFixed(3);
      r.deltas = [];
      let allMatch = true;
      for (let i = 0; i < pageCount; i += 1) {
        const sb = src.getPages()[i].getMediaBox();
        const ob = out.boxes[i];
        const dw = (ob.w - sb.width) / 2;
        const dh = (ob.h - sb.height) / 2;
        r.deltas.push([+dw.toFixed(3), +dh.toFixed(3)]);
        if (!closeEnough(dw, expected) || !closeEnough(dh, expected)) allMatch = false;
      }
      r.pagesMatch = pageCount === out.pages;
      r.marginsExact = allMatch;
      r.pagesWithWrongMargins = r.deltas.map((d, i) => (closeEnough(d[0], expected) && closeEnough(d[1], expected) ? null : i + 1)).filter(Boolean);
      r.validPdf = out.pages > 0;
    }
    r.logs = logs;
    record(r);
  } catch (e) {
    r.failure = e.message;
    r.logs = logs;
    await page.screenshot({ path: `${OUT}/margin-${String(label ?? margin).replace(/[^a-z0-9.-]/gi, '_')}.png` }).catch(() => {});
    record(r);
  } finally { await ctx.close(); }
}

async function checkLayout(url, viewport, label) {
  const { ctx, page, logs } = await newPage(viewport);
  const r = { test: 'layout', url, viewport: `${viewport.width}x${viewport.height}` };
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    r.metrics = await page.evaluate(() => {
      const de = document.documentElement;
      const se = document.scrollingElement;
      const overflowing = [...document.querySelectorAll('body *')].filter((el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (style.position === 'fixed' || rect.width === 0 || rect.height === 0) return false;
        return rect.right > window.innerWidth + 1 || rect.left < -1;
      }).slice(0, 12).map((el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')} right=${Math.round(el.getBoundingClientRect().right)} left=${Math.round(el.getBoundingClientRect().left)}`);
      return {
        innerWidth: window.innerWidth,
        scrollWidth: Math.max(de.scrollWidth, se?.scrollWidth ?? 0),
        bodyScrollWidth: document.body.scrollWidth,
        overflowing,
      };
    });
    r.ok = r.metrics.scrollWidth <= r.metrics.innerWidth + 1;
    await page.screenshot({ path: `${OUT}/layout-${label}.png`, fullPage: false });
    r.logs = logs;
    record(r);
  } catch (e) {
    r.failure = e.message;
    record(r);
  } finally { await ctx.close(); }
}

// ---- 1. corpus sweep ----
const corpus = ['acroform', 'attachment', 'blank-mixed', 'corrupt', 'images', 'mixed-sizes', 'not-a-pdf', 'one-page', 'protected', 'rotated', 'scanned', 'simple-3p', 'sixty-pages', 'tables', 'twelve-pages', 'zero-byte'];
for (const name of corpus) await checkCorpusFile(`${name}.pdf`);

// ---- 2. margin control matrix ----
for (const [m, label] of [[0, '0'], [10, '10'], [25.4, '25.4'], [-5, '-5'], [9999, '9999'], ['', 'empty']]) {
  await checkMargin('simple-3p.pdf', m, label);
}

// ---- 3. layout at both viewports ----
for (const [url, label] of [
  [`${BASE}/pdf-tools/pdf-margins/`, 'landing'],
  [`${BASE}/app/pdf-margins/`, 'app'],
]) {
  await checkLayout(url, { width: 1440, height: 1000 }, `${label}-desktop`);
  await checkLayout(url, { width: 390, height: 844 }, `${label}-mobile`);
}

await writeFile(`${OUT}/results.json`, JSON.stringify(results, null, 2));
await browser.close();
console.log('DONE');
