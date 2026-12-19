import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-size-analyzer';
const SHOTS = join(OUT, 'shots');
mkdirSync(SHOTS, { recursive: true });

const fixtures = readdirSync(CORPUS).filter((n) => n.endsWith('.pdf')).sort();
const expectedPages = {
  'acroform.pdf': 1, 'attachment.pdf': 1, 'blank-mixed.pdf': 4, 'images.pdf': 2,
  'mixed-sizes.pdf': 5, 'one-page.pdf': 1, 'protected.pdf': 1, 'rotated.pdf': 4,
  'scanned.pdf': 1, 'simple-3p.pdf': 3, 'sixty-pages.pdf': 60, 'tables.pdf': 2,
  'twelve-pages.pdf': 12,
};
const invalid = new Set(['corrupt.pdf', 'not-a-pdf.pdf', 'zero-byte.pdf']);

const report = { landing: [], corpus: [], controls: [], overflow: [], console: [] };
let failures = 0;

function fail(section, title, detail, extra = {}) {
  failures += 1;
  report[section].push({ ok: false, title, detail, ...extra });
  console.log(`FAIL [${section}] ${title}: ${detail}`);
}
function pass(section, title, extra = {}) {
  report[section].push({ ok: true, title, ...extra });
  console.log(`ok   [${section}] ${title}`);
}

function attachTelemetry(page, label) {
  const events = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') events.push({ kind: 'console', text: msg.text() });
  });
  page.on('pageerror', (err) => events.push({ kind: 'pageerror', text: String(err.message || err) }));
  page.on('requestfailed', (req) => {
    const failure = req.failure()?.errorText ?? '';
    if (/ERR_ABORTED/.test(failure)) return;
    events.push({ kind: 'requestfailed', text: `${req.url()} ${failure}` });
  });
  return { label, events };
}

function summarizeTelemetry(tel) {
  if (!tel.events.length) return;
  for (const ev of tel.events) {
    report.console.push({ label: tel.label, ...ev });
    console.log(`CONSOLE [${tel.label}] ${ev.kind}: ${ev.text.slice(0, 300)}`);
  }
}

async function overflowCheck(page, label, section = 'overflow') {
  const res = await page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        const style = getComputedStyle(el);
        if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') continue;
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 80),
          left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
        });
      }
    }
    return {
      vw,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      offenders: offenders.slice(0, 8),
    };
  });
  const horizontal = res.docScrollWidth > res.vw + 1;
  if (horizontal) {
    fail(section, `horizontal overflow: ${label}`, JSON.stringify(res));
  } else {
    pass(section, `no horizontal overflow: ${label}`, { vw: res.vw, scrollWidth: res.docScrollWidth, offenders: res.offenders });
  }
  return res;
}

async function settle(page) {
  // Wait for live run output or an error to appear.
  await page.waitForFunction(() => {
    const table = document.querySelector('[data-wb-output] .wb-table');
    const error = document.querySelector('[data-wb-error]:not([hidden])');
    const status = document.querySelector('[data-wb-status]');
    return Boolean(table || error) || (status && !/Processing/.test(status.textContent || '') && status.textContent === '');
  }, null, { timeout: 20000 }).catch(() => {});
  // Give preview rendering and any trailing console errors a moment.
  await page.waitForTimeout(400);
}

async function readResult(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-wb-output] .wb-table tr')].map((tr) =>
      [...tr.querySelectorAll('th,td')].map((c) => c.textContent?.trim() ?? ''));
    const errorEl = document.querySelector('[data-wb-error]');
    const metaEl = document.querySelector('[data-wb-meta]');
    const statusEl = document.querySelector('[data-wb-status]');
    const previewMeta = document.querySelector('[data-generic-meta]');
    const previewStatus = document.querySelector('[data-wb-preview] [data-preview-status], [data-wb-preview] .preview-status');
    return {
      rows,
      error: errorEl && !errorEl.hidden ? (errorEl.textContent || '').trim() : '',
      meta: metaEl && !metaEl.hidden ? (metaEl.textContent || '').trim() : '',
      status: (statusEl?.textContent || '').trim(),
      previewMeta: (previewMeta?.textContent || '').trim(),
      previewStatus: (previewStatus?.textContent || '').trim(),
      downloadLinks: [...document.querySelectorAll('[data-wb-actions] a')].map((a) => a.textContent?.trim()),
    };
  });
}

const browser = await chromium.launch();
const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// ---------- Landing route ----------
for (const [vpName, ctx] of [['desktop', desktop], ['mobile', mobile]]) {
  const page = await ctx.newPage();
  const tel = attachTelemetry(page, `landing/${vpName}`);
  await page.goto(`${BASE}/pdf-tools/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  const heading = (await page.locator('h1').first().textContent().catch(() => '')) || '';
  if (!heading.trim()) fail('landing', `landing ${vpName} has no h1`, '');
  else pass('landing', `landing ${vpName} h1: ${heading.trim()}`);
  await overflowCheck(page, `landing ${vpName}`);
  summarizeTelemetry(tel);
  await page.screenshot({ path: join(SHOTS, `landing-${vpName}.png`), fullPage: false });
  await page.close();
}

// ---------- Corpus on app route, desktop ----------
for (const name of fixtures) {
  const path = join(CORPUS, name);
  const size = statSync(path).size;
  const page = await desktop.newPage();
  const tel = attachTelemetry(page, `app/desktop/${name}`);
  await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-wb-file]').setInputFiles(path);
  await settle(page);
  const res = await readResult(page);
  const overflow = await overflowCheck(page, `app desktop ${name}`);
  const pagesRow = res.rows.find((r) => r[0] === 'Pages')?.[1];
  const sizeRow = res.rows.find((r) => r[0] === 'Total size')?.[1] ?? '';
  const imgRow = res.rows.find((r) => r[0] === 'Embedded image XObjects')?.[1];
  const tipRow = res.rows.find((r) => r[0] === 'Tip')?.[1] ?? '';

  if (invalid.has(name)) {
    if (!res.error) fail('corpus', `${name} should error`, `no error shown; rows=${JSON.stringify(res.rows)} meta=${res.meta}`);
    else pass('corpus', `${name} errors: ${res.error.slice(0, 90)}`);
    if (res.rows.length) fail('corpus', `${name} shows result table despite invalid input`, JSON.stringify(res.rows));
  } else {
    if (res.error) fail('corpus', `${name} errors unexpectedly`, res.error);
    else if (!res.rows.length) fail('corpus', `${name} produced no table`, `meta=${res.meta}`);
    else {
      const sizeDigits = Number(sizeRow.replace(/[^0-9]/g, ''));
      if (sizeDigits !== size) fail('corpus', `${name} total size mismatch`, `expected ${size} bytes, row "${sizeRow}"`);
      else pass('corpus', `${name} size ${size} bytes`);
      const expected = expectedPages[name];
      if (expected !== undefined && Number(pagesRow) !== expected) {
        fail('corpus', `${name} page count mismatch`, `expected ${expected}, row "${pagesRow}"`);
      } else pass('corpus', `${name} pages ${pagesRow}`);
      if (name === 'images.pdf') {
        if (!(Number(imgRow) > 0)) fail('corpus', 'images.pdf reports no image XObjects', `row "${imgRow}"`);
        else pass('corpus', `images.pdf image XObjects ${imgRow}`);
        if (!/image/i.test(tipRow)) fail('corpus', 'images.pdf tip does not mention images', tipRow);
      }
    }
  }
  if (size === 0 && res.rows.length) fail('corpus', 'zero-byte file produced a table', JSON.stringify(res.rows));
  summarizeTelemetry(tel);
  if (res.error) await page.screenshot({ path: join(SHOTS, `app-${name}-error.png`) });
  await page.close();
}

// ---------- Corpus on app route, mobile (layout only) ----------
for (const name of ['simple-3p.pdf', 'images.pdf', 'sixty-pages.pdf', 'tables.pdf', 'corrupt.pdf']) {
  const page = await mobile.newPage();
  const tel = attachTelemetry(page, `app/mobile/${name}`);
  await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  await overflowCheck(page, `app mobile empty ${name}`);
  await page.locator('input[type=file][data-wb-file]').setInputFiles(join(CORPUS, name));
  await settle(page);
  const res = await readResult(page);
  const overflow = await overflowCheck(page, `app mobile ${name}`);
  if (overflow.offenders.length) {
    await page.screenshot({ path: join(SHOTS, `mobile-${name}.png`), fullPage: false });
  }
  if (name !== 'corrupt.pdf' && res.error) fail('corpus', `mobile ${name} errors unexpectedly`, res.error);
  if (name === 'corrupt.pdf' && !res.error) fail('corpus', 'mobile corrupt.pdf should error', '');
  summarizeTelemetry(tel);
  await page.close();
}

// ---------- Controls ----------
{
  const page = await desktop.newPage();
  const tel = attachTelemetry(page, 'controls');
  await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  const input = page.locator('input[type=file][data-wb-file]');
  const fixture = join(CORPUS, 'simple-3p.pdf');

  // 1. Choose file via picker input
  await input.setInputFiles(fixture);
  await settle(page);
  let res = await readResult(page);
  if (!res.rows.length) fail('controls', 'choose file did not produce result', JSON.stringify(res));
  else pass('controls', 'choose file produces result');

  // 2. Run button re-runs
  const runBtn = page.locator('[data-wb-run]').first();
  if (!(await runBtn.isVisible())) fail('controls', 'run button not visible after file selection', '');
  else {
    await runBtn.click();
    await settle(page);
    res = await readResult(page);
    if (!res.rows.length) fail('controls', 'run button cleared result', JSON.stringify(res));
    else pass('controls', `run button re-runs (status "${res.status}")`);
  }

  // 3. Upload again opens the file chooser
  const uploadAgain = page.locator('[data-upload-again]').first();
  if (!(await uploadAgain.isVisible())) fail('controls', 'Upload again not visible', '');
  else {
    const chooser = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
    await uploadAgain.click();
    const fc = await chooser;
    if (!fc) fail('controls', 'Upload again did not open the file chooser', '');
    else pass('controls', 'Upload again opens the file chooser');
  }

  // 4. Cancelling the picker (empty selection) keeps the current document
  await input.setInputFiles([]);
  await page.waitForTimeout(400);
  res = await readResult(page);
  if (!res.rows.length) fail('controls', 'empty selection cleared existing result', JSON.stringify(res));
  else pass('controls', 'empty selection keeps existing result');

  // 5. Replacing with an invalid file shows an error and clears the table
  await input.setInputFiles(join(CORPUS, 'corrupt.pdf'));
  await settle(page);
  res = await readResult(page);
  if (!res.error) fail('controls', 'invalid replacement shows no error', JSON.stringify(res));
  else pass('controls', `invalid replacement errors: ${res.error.slice(0, 80)}`);
  if (res.rows.length) fail('controls', 'invalid replacement leaves stale table', JSON.stringify(res.rows));

  // 6. Drop a file on the drop zone
  await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  const bytes = readFileSync(fixture).toString('base64');
  await page.evaluate(async (b64) => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
    const file = new File([arr], 'dropped.pdf', { type: 'application/pdf' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const target = document.querySelector('[data-wb-drop]') ?? document.querySelector('.wb-input-panel');
    for (const type of ['dragenter', 'dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
  }, bytes);
  await settle(page);
  res = await readResult(page);
  if (!res.rows.length) fail('controls', 'drop did not produce result', JSON.stringify(res));
  else pass('controls', 'drop produces result');

  summarizeTelemetry(tel);
  await page.close();
}

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();
console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} FAILURE(S)`}`);
process.exit(failures ? 1 : 0);
