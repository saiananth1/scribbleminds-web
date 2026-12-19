import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-delete-blank';
const LANDING = `${BASE}/pdf-tools/pdf-delete-blank/`;
const APP = `${BASE}/app/pdf-delete-blank/`;

const results = [];
const failures = [];
let scenario = 'init';
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];

function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) {
    failures.push({ name, detail });
    console.log(`FAIL  ${name} :: ${detail}`);
  } else {
    console.log(`ok    ${name}${detail ? ` :: ${detail}` : ''}`);
  }
}

async function pdfText(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0, stopAtErrors: true, disableWorkerRendering: true });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

function attach(page) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push({ scenario, text: msg.text() });
  });
  page.on('pageerror', (err) => pageErrors.push({ scenario, text: err.message }));
  page.on('requestfailed', (req) => failedRequests.push({ scenario, url: req.url(), error: req.failure()?.errorText }));
}

async function fileToB64(page) {
  return page.evaluate(async () => {
    const a = document.querySelector('[data-wb-actions] a[download]');
    if (!a) return null;
    const blob = await (await fetch(a.href)).blob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  });
}

async function waitForRun(page, timeout = 90000) {
  await page.waitForFunction(() => {
    const form = document.querySelector('form[data-workbench-tool]');
    if (!form) return false;
    const err = form.querySelector('[data-wb-error]');
    const dl = form.querySelector('[data-wb-actions] a[download]');
    const btn = form.querySelector('[data-wb-run]');
    return !btn.disabled && ((err && !err.hidden && err.textContent.trim().length > 0) || dl);
  }, null, { timeout });
}

async function state(page) {
  return page.evaluate(() => {
    const form = document.querySelector('form[data-workbench-tool]');
    const err = form.querySelector('[data-wb-error]');
    const dl = form.querySelector('[data-wb-actions] a[download]');
    const meta = form.querySelector('[data-wb-meta]');
    const status = form.querySelector('[data-wb-status]');
    return {
      error: err && !err.hidden ? err.textContent.trim() : '',
      meta: meta ? meta.textContent.trim() : '',
      href: dl ? dl.getAttribute('href') : null,
      filename: dl ? dl.getAttribute('download') : null,
      status: status ? status.textContent.trim() : '',
      stage: form.dataset.wbStage,
    };
  });
}

async function setFile(page, name) {
  await page.setInputFiles('input[type=file][data-wb-file]', `${CORPUS}/${name}`);
  await page.waitForFunction(() => {
    const form = document.querySelector('form[data-workbench-tool]');
    return form && form.dataset.wbStage === 'workspace';
  });
}

async function setMode(page, mode) {
  await page.selectOption('select[name="mode"]', mode);
}

async function setPages(page, value) {
  await page.fill('input[name="pages"]', value);
}

async function run(page) {
  await page.click('button[data-wb-run]');
  await waitForRun(page);
  return state(page);
}

async function saveDownload(page, label) {
  const b64 = await fileToB64(page);
  if (!b64) return null;
  const bytes = Buffer.from(b64, 'base64');
  const path = `${OUT}/out-${label}.pdf`;
  await writeFile(path, bytes);
  return { bytes, path };
}

const b = await chromium.launch();
const context = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
attach(page);

// ---------- 1. Load landing route ----------
scenario = 'load-landing';
{
  const resp = await page.goto(LANDING, { waitUntil: 'networkidle' });
  record('landing route responds 200', resp.status() === 200, `status ${resp.status()}`);
  record('landing title', (await page.title()).includes('PDF'), await page.title());
  record('landing renders tool form', await page.locator('form[data-workbench-tool]').count() === 1);
  const labels = await page.locator('.wb-fields label').allTextContents();
  record('field labels present', labels.length >= 3, JSON.stringify(labels));
  const selectOptions = await page.locator('select[name="mode"] option').evaluateAll((opts) => opts.map((o) => ({ value: o.value, label: o.textContent })));
  record('mode select has blank+ranges', selectOptions.map(o => o.value).join(',') === 'blank,ranges', JSON.stringify(selectOptions));
}

// ---------- 2. Corpus sweep in blank mode (landing route) ----------
const corpusExpectations = {
  'simple-3p.pdf': { pages: 3 },
  'mixed-sizes.pdf': { pages: 5 },
  'rotated.pdf': { pages: 4 },
  'images.pdf': { pages: 2 },
  'tables.pdf': { pages: 2 },
  'acroform.pdf': { pages: 1 },
  'attachment.pdf': { pages: 1 },
  'scanned.pdf': { pages: 1 }, // all-blank fallback keeps every page
  'one-page.pdf': { pages: 1 },
  'twelve-pages.pdf': { pages: 12 },
  'sixty-pages.pdf': { pages: 60 },
  'blank-mixed.pdf': { pages: 2 },
  'corrupt.pdf': { error: true },
  'zero-byte.pdf': { error: true },
  'not-a-pdf.pdf': { error: true },
  'protected.pdf': { errorOrDownload: true },
};
const corpusOut = {};
for (const [name, exp] of Object.entries(corpusExpectations)) {
  scenario = `corpus:${name}`;
  try {
    await setFile(page, name);
    await setMode(page, 'blank');
    const st = await run(page);
    let ok;
    let detail = `error=${JSON.stringify(st.error)} meta=${JSON.stringify(st.meta)} file=${st.filename}`;
    if (exp.error) {
      ok = Boolean(st.error) && !st.href;
    } else if (exp.errorOrDownload) {
      ok = Boolean(st.error || st.href);
    } else {
      ok = Boolean(st.href);
      if (ok) {
        const saved = await saveDownload(page, name.replace('.pdf', '') + '-blank');
        try {
          const pages = await pdfText(saved.bytes);
          corpusOut[name] = pages;
          ok = pages.length === exp.pages;
          detail += ` outPages=${pages.length} expected=${exp.pages}`;
        } catch (err) {
          ok = false;
          detail += ` outOpenError=${err.message}`;
        }
      }
    }
    record(`blank mode accepts ${name}`, ok, detail);
  } catch (err) {
    record(`blank mode accepts ${name}`, false, `threw ${err.message}`);
  }
}

// protected.pdf in ranges mode with a range that matches nothing: pdf-lib copies the encrypted page.
scenario = 'corpus:protected-ranges';
{
  await setFile(page, 'protected.pdf');
  await setMode(page, 'ranges');
  await setPages(page, '999');
  const st = await run(page);
  let detail = `error=${JSON.stringify(st.error)} meta=${JSON.stringify(st.meta)} file=${st.filename}`;
  let ok = true;
  if (st.href) {
    const saved = await saveDownload(page, 'protected-ranges');
    try {
      const pages = await pdfText(saved.bytes);
      detail += ` outPages=${pages.length} text=${JSON.stringify(pages.map((t) => t.slice(0, 40)))}`;
      ok = pages.length === 1;
    } catch (err) {
      ok = false;
      detail += ` outOpenError=${err.message}`;
    }
  }
  record('ranges mode on protected.pdf behaves', ok, detail);
}

// ---------- 3. Blank detection on blank-mixed ----------
scenario = 'blank-mixed-detection';
{
  await setFile(page, 'blank-mixed.pdf');
  await setMode(page, 'blank');
  const st = await run(page);
  record('blank-mixed reports 2 of 4 kept', /Kept 2 of 4 pages/.test(st.meta), st.meta);
  if (st.href) {
    const saved = await saveDownload(page, 'blank-mixed-blank');
    const pages = await pdfText(saved.bytes);
    record('blank-mixed keeps pages 1 and 3', JSON.stringify(pages) === JSON.stringify(['Text page 1', 'Text page 3']), JSON.stringify(pages));
  } else {
    record('blank-mixed produces download', false, `error=${st.error}`);
  }
}

// ---------- 4. Ranges mode ----------
const twelveText = corpusOut['twelve-pages.pdf'];
const rangeCase = async (label, value, expectKept, expectError = false) => {
  scenario = `ranges:${label}`;
  await setFile(page, 'twelve-pages.pdf');
  await setMode(page, 'ranges');
  await setPages(page, value);
  const st = await run(page);
  if (expectError) {
    record(`ranges "${value}" refuses to delete every page`, /delete every page/i.test(st.error), `error=${JSON.stringify(st.error)}`);
    return;
  }
  if (!st.href) {
    record(`ranges "${value}" produces download`, false, `error=${st.error}`);
    return;
  }
  const saved = await saveDownload(page, `twelve-ranges-${label}`);
  const pages = await pdfText(saved.bytes);
  const keptExpected = twelveText.filter((_, i) => expectKept.includes(i + 1));
  record(`ranges "${value}" keeps ${expectKept.length} pages`, pages.length === expectKept.length && JSON.stringify(pages) === JSON.stringify(keptExpected), `got ${pages.length}: ${JSON.stringify(pages.map(t => t.slice(0, 12)))} meta=${st.meta}`);
};
await rangeCase('valid', '2,4-5', [1, 3, 6, 7, 8, 9, 10, 11, 12]);
await rangeCase('reversed', '5-2', [1, 6, 7, 8, 9, 10, 11, 12]);
await rangeCase('zero', '0', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
await rangeCase('999', '999', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
await rangeCase('abc', 'abc', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
await rangeCase('last', '12', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
await rangeCase('all', '1-12', [], true);

// deleting every page on blank-mixed via list
scenario = 'ranges:delete-all-blank-mixed';
{
  await setFile(page, 'blank-mixed.pdf');
  await setMode(page, 'ranges');
  await setPages(page, '1,2,3,4');
  const st = await run(page);
  record('ranges "1,2,3,4" refuses to delete every page', /delete every page/i.test(st.error) && !st.href, `error=${JSON.stringify(st.error)}`);
}

// Huge-but-plausible range: UI thread is blocked while the parser walks every number.
scenario = 'ranges:huge-range';
{
  await setFile(page, 'twelve-pages.pdf');
  await setMode(page, 'ranges');
  await setPages(page, '1-10000000000');
  const t0 = Date.now();
  const st = await run(page);
  const elapsed = Date.now() - t0;
  record('huge range does not freeze the UI', elapsed < 2000, `run took ${elapsed} ms; meta=${JSON.stringify(st.meta)}`);
}

// ---------- 5. Controls ----------
scenario = 'controls:upload-again';
{
  await setFile(page, 'one-page.pdf');
  const fcPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await page.click('[data-upload-again]');
  const fc = await fcPromise;
  record('Upload again opens file chooser', Boolean(fc));
  if (fc) await fc.setFiles([]).catch(() => {});
  // Existing document should stay when the picker is cancelled.
  const previewText = await page.locator('[data-wb-preview]').innerText().catch(() => '');
  record('cancelled Upload again keeps existing document', (await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage')) === 'workspace', `previewHasName=${previewText.includes('one-page.pdf')}`);
}

scenario = 'controls:download-click';
let onePageResult = false;
{
  await setFile(page, 'one-page.pdf');
  await setMode(page, 'blank');
  const st = await run(page);
  onePageResult = Boolean(st.href);
  const dlPromise = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  await page.click('[data-wb-actions] a[download]');
  const dl = await dlPromise;
  record('Download link triggers download', Boolean(dl), dl ? await dl.suggestedFilename() : 'no download event');
  if (dl) {
    const p = await dl.path();
    const bytes = await readFile(p);
    const pages = await pdfText(bytes);
    record('downloaded PDF reopens with 1 page', pages.length === 1, `${pages.length} pages, text=${JSON.stringify(pages[0]?.slice(0, 30))}`);
  }
}

scenario = 'controls:export-as';
{
  if (onePageResult) {
    await page.click('.editor-secondary-row .compress-export > button');
    const menuVisible = await page.locator('.editor-secondary-row .compress-menu:not([hidden])').count();
    record('Export As opens menu', menuVisible === 1);
    const items = await page.locator('.editor-secondary-row .compress-menu [role="menuitem"]').allTextContents();
    record('Export As menu items', items.join('|') === 'Image (.jpg)|Image (.png)', items.join('|'));
    const dlPromise = page.waitForEvent('download', { timeout: 60000 }).catch(() => null);
    await page.click('.editor-secondary-row .compress-menu [role="menuitem"]:has-text("Image (.png)")');
    const dl = await dlPromise;
    record('Export As PNG downloads', Boolean(dl), dl ? await dl.suggestedFilename() : 'no download event');
    const status = await page.locator('[data-wb-status]').textContent();
    record('Export As reports status', /Exported/.test(status ?? ''), JSON.stringify(status));
  } else {
    record('Export As test skipped (no result)', false, 'no result from previous step');
  }
}

scenario = 'controls:print';
{
  await page.click('button[aria-label^="Print result"]');
  await page.waitForTimeout(3000);
  const status = await page.locator('[data-wb-status]').textContent();
  const error = await page.locator('[data-wb-error]').textContent();
  record('Print control completes without error', !error?.trim(), `status=${JSON.stringify(status)} error=${JSON.stringify(error)}`);
}

scenario = 'controls:delete-result';
{
  await page.click('button[aria-label^="Delete result"]');
  const st = await state(page);
  record('Delete result resets to empty state', st.stage === 'app-empty' && !st.href && !st.error, JSON.stringify(st));
}

scenario = 'controls:continue-links';
{
  await setFile(page, 'one-page.pdf');
  await setMode(page, 'blank');
  await run(page);
  const hrefs = await page.locator('.wb-pdf-result a[href]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')))].filter((h) => h && h.startsWith('/')));
  let bad = [];
  for (const href of hrefs) {
    const resp = await context.request.get(`${BASE}${href}`, { maxRedirects: 0 }).catch(() => null);
    if (!resp || resp.status() >= 400) bad.push(`${href} -> ${resp ? resp.status() : 'request failed'}`);
  }
  record('continue links resolve', hrefs.length > 0 && bad.length === 0, `links=${hrefs.length} bad=${JSON.stringify(bad)}`);
}

// ---------- 6. App route ----------
scenario = 'app-route';
{
  const resp = await page.goto(APP, { waitUntil: 'networkidle' });
  record('app route responds 200', resp.status() === 200, `status ${resp.status()}`);
  const stage0 = await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage');
  record('app route starts in empty stage', stage0 === 'app-empty', stage0 ?? '');
  await setFile(page, 'blank-mixed.pdf');
  await setMode(page, 'blank');
  const st = await run(page);
  record('app route blank-mixed keeps 2 of 4', /Kept 2 of 4 pages/.test(st.meta), `meta=${st.meta} error=${st.error}`);
  if (st.href) {
    const saved = await saveDownload(page, 'app-blank-mixed');
    const pages = await pdfText(saved.bytes);
    record('app route download reopens with 2 pages', pages.length === 2 && JSON.stringify(pages) === JSON.stringify(['Text page 1', 'Text page 3']), JSON.stringify(pages));
  } else record('app route download present', false, st.error);
  const reset = page.locator('[data-app-reset]');
  if (await reset.count()) {
    await reset.click();
    const st2 = await state(page);
    record('app header Reset clears workspace', st2.stage === 'app-empty' && !st2.href && !st2.error, JSON.stringify(st2));
  } else {
    record('app header Reset exists', false, 'no [data-app-reset] on app route');
  }
}

// ---------- 7. Layout overflow at both viewports ----------
async function layoutCheck(label, url, withFile) {
  scenario = `layout:${label}`;
  await page.setViewportSize(label.includes('mobile') ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
  await page.goto(url, { waitUntil: 'networkidle' });
  if (withFile) {
    await setFile(page, 'blank-mixed.pdf');
    await setMode(page, 'ranges');
    await setPages(page, '2');
    await run(page);
  }
  const metrics = await page.evaluate(() => {
    const vw = window.innerWidth;
    const docOverflow = document.documentElement.scrollWidth - vw;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1) {
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none' || style.position === 'fixed') continue;
        offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
      }
    }
    return { vw, docOverflow, scrollWidth: document.documentElement.scrollWidth, offenders: offenders.slice(0, 8) };
  });
  const ok = metrics.docOverflow <= 1 && metrics.offenders.length === 0;
  record(`no horizontal overflow ${label}`, ok, JSON.stringify(metrics));
  if (!ok) await page.screenshot({ path: `${OUT}/overflow-${label}.png` });
}
await layoutCheck('desktop-landing', LANDING, false);
await layoutCheck('desktop-workspace-result', LANDING, true);
await layoutCheck('mobile-landing', LANDING, false);
await layoutCheck('mobile-workspace-result', LANDING, true);
await layoutCheck('desktop-app', APP, true);
await layoutCheck('mobile-app', APP, true);

// ---------- 8. Console / pageerror / request failures ----------
record('no console errors', consoleErrors.length === 0, JSON.stringify(consoleErrors));
record('no page errors', pageErrors.length === 0, JSON.stringify(pageErrors));
record('no failed requests', failedRequests.length === 0, JSON.stringify(failedRequests));

await b.close();

const summary = {
  total: results.length,
  passed: results.filter((r) => r.ok).length,
  failed: failures.length,
  failures,
  consoleErrors,
  pageErrors,
  failedRequests,
};
await writeFile(`${OUT}/audit-summary.json`, JSON.stringify(summary, null, 2));
console.log(`\nSUMMARY: ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
