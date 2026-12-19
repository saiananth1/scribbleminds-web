// One-tool audit: pdf-reverse. Throwaway script (not part of the repo).
import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-reverse';
const DOWN = path.join(OUT, 'downloads');
await mkdir(DOWN, { recursive: true });

const results = [];
const record = (entry) => { results.push(entry); console.log('RESULT', JSON.stringify(entry)); };

async function pdfInfo(filePath) {
  const data = new Uint8Array(await readFile(filePath));
  const task = getDocument({ data, verbosity: 0, useSystemFonts: false, disableFontFace: true });
  const doc = await task.promise;
  const numPages = doc.numPages;
  const pages = [];
  for (let i = 1; i <= numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
    const vp = page.getViewport({ scale: 1 });
    pages.push({ text, width: Math.round(vp.width * 100) / 100, height: Math.round(vp.height * 100) / 100, rotate: page.rotate });
  }
  await task.destroy();
  return { pageCount: numPages, pages };
}

function compareReversed(orig, out) {
  const issues = [];
  if (out.pageCount !== orig.pageCount) issues.push(`page count changed ${orig.pageCount} -> ${out.pageCount}`);
  const n = Math.min(orig.pageCount, out.pageCount);
  for (let i = 0; i < n; i++) {
    const o = orig.pages[orig.pageCount - 1 - i];
    const r = out.pages[i];
    if (o.text !== r.text) issues.push(`page ${i + 1}: text expected ${JSON.stringify(o.text).slice(0, 90)} got ${JSON.stringify(r.text).slice(0, 90)}`);
    if (Math.abs(o.width - r.width) > 0.5 || Math.abs(o.height - r.height) > 0.5) issues.push(`page ${i + 1}: size expected ${o.width}x${o.height} got ${r.width}x${r.height}`);
    if (o.rotate !== r.rotate) issues.push(`page ${i + 1}: rotation expected ${o.rotate} got ${r.rotate}`);
  }
  return issues;
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();

const events = [];
let phase = 'setup';
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') events.push({ phase, kind: `console-${m.type()}`, text: m.text().slice(0, 500) });
});
page.on('pageerror', (e) => events.push({ phase, kind: 'pageerror', text: String(e.message).slice(0, 500) }));
page.on('requestfailed', (r) => events.push({ phase, kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText}` }));

const fileInput = () => page.locator('input[type=file]').first();
const runBtn = () => page.locator('[data-wb-run]').first();
const errorBox = () => page.locator('[data-wb-error]').first();

async function gotoApp() {
  await page.goto(`${BASE}/app/pdf-reverse/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
}

async function chooseFile(fixture) {
  await fileInput().setInputFiles(path.join(CORPUS, fixture));
  await page.waitForFunction(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage === 'workspace');
  await page.waitForFunction(() => !document.querySelector('[data-wb-actions] a[download]'));
  await page.waitForTimeout(150);
}

async function runTool() {
  await runBtn().waitFor({ state: 'visible' });
  await runBtn().click();
  await page.waitForFunction(() => {
    const btn = document.querySelector('[data-wb-run]');
    if (!btn || btn.disabled) return false;
    const err = document.querySelector('[data-wb-error]');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return Boolean((err && !err.hidden && err.textContent.trim()) || dl);
  }, null, { timeout: 180000 });
  const err = (await errorBox().innerText().catch(() => '')).trim();
  const meta = (await page.locator('[data-wb-meta]').first().innerText().catch(() => '')).trim();
  const status = (await page.locator('[data-wb-status]').first().innerText().catch(() => '')).trim();
  const links = await page.locator('[data-wb-actions] a[download]').evaluateAll((as) => as.map((a) => ({ download: a.download, text: a.textContent.trim() })));
  return { err, meta, status, links };
}

async function saveDownload(prefix) {
  const link = page.locator('[data-wb-actions] a[download]').first();
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), link.click()]);
  const name = download.suggestedFilename();
  const dest = path.join(DOWN, `${prefix}__${name}`);
  await download.saveAs(dest);
  return { name, dest };
}

async function deleteResult() {
  const del = page.locator('[aria-label="Delete result"]').first();
  if (await del.count()) {
    await del.click();
    await page.waitForTimeout(400);
    return true;
  }
  return false;
}

async function layoutCheck(label, shot) {
  const data = await page.evaluate(() => {
    const vw = window.innerWidth;
    const overflow = document.documentElement.scrollWidth - vw;
    const controls = [];
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) continue;
      if (el.matches('button, a, input, select, textarea, [role=menuitem], label')) controls.push({ el, r });
      if (r.right > vw + 1 || r.left < -1) {
        offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 50), text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
      }
    }
    const overlaps = [];
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 4 && y > 4) overlaps.push({ a: (a.el.innerText || a.el.getAttribute('aria-label') || a.el.tagName).trim().slice(0, 40), b: (b.el.innerText || b.el.getAttribute('aria-label') || b.el.tagName).trim().slice(0, 40), area: Math.round(x * y) });
    }
    return { vw, overflow, offenderCount: offenders.length, offenders: offenders.slice(0, 20), overlaps: overlaps.slice(0, 20) };
  });
  await page.screenshot({ path: path.join(OUT, 'shots', `${shot}.png`), fullPage: true });
  record({ kind: 'layout', label, viewport: data.vw, overflow: data.overflow, offenderCount: data.offenderCount, offenders: data.offenders, overlaps: data.overlaps });
  return data;
}

// ---------- A. empty submit ----------
phase = 'empty-submit';
await gotoApp();
await page.evaluate(() => document.querySelector('form[data-workbench-tool]').requestSubmit());
await page.waitForTimeout(800);
record({ kind: 'control', name: 'submit with no file', error: (await errorBox().innerText().catch(() => '')).trim(), status: (await page.locator('[data-wb-status]').first().innerText().catch(() => '')).trim() });

// ---------- B. valid corpus ----------
const validFixtures = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf'];
await gotoApp();
for (const fixture of validFixtures) {
  phase = `valid:${fixture}`;
  await chooseFile(fixture);
  const run = await runTool();
  if (run.err) {
    record({ kind: 'fixture', fixture, outcome: 'unexpected-error', error: run.err, meta: run.meta, status: run.status, links: run.links });
    continue;
  }
  const saved = await saveDownload(fixture.replace(/\.pdf$/i, ''));
  try {
    const orig = await pdfInfo(path.join(CORPUS, fixture));
    const out = await pdfInfo(saved.dest);
    const issues = compareReversed(orig, out);
    record({ kind: 'fixture', fixture, outcome: issues.length ? 'mismatch' : 'ok', pagesIn: orig.pageCount, pagesOut: out.pageCount, filename: saved.name, meta: run.meta, issues });
  } catch (e) {
    record({ kind: 'fixture', fixture, outcome: 'download-unreadable', filename: saved.name, error: String(e.message) });
  }
  if (fixture === 'one-page.pdf') {
    // controls on a real result: export single-page PNG, print, delete
    phase = 'controls:one-page';
    try {
      await page.getByRole('button', { name: 'Export As' }).first().click();
      const [png] = await Promise.all([
        page.waitForEvent('download', { timeout: 60000 }),
        page.getByRole('menuitem', { name: 'Image (.png)' }).click(),
      ]);
      record({ kind: 'control', name: 'Export As -> Image (.png)', download: png.suggestedFilename(), status: (await page.locator('[data-wb-status]').first().innerText()).trim(), error: (await errorBox().innerText().catch(() => '')).trim() });
    } catch (e) {
      record({ kind: 'control', name: 'Export As -> Image (.png)', error: `FAILED: ${String(e.message).slice(0, 200)}` });
    }
    try {
      await page.locator('[aria-label^="Print result"]').first().click();
      await page.waitForFunction(() => /Print dialog requested|print/i.test(document.querySelector('[data-wb-status]')?.textContent || ''), null, { timeout: 60000 });
      record({ kind: 'control', name: 'Print result (1 page)', status: (await page.locator('[data-wb-status]').first().innerText()).trim(), error: (await errorBox().innerText().catch(() => '')).trim() });
    } catch (e) {
      record({ kind: 'control', name: 'Print result (1 page)', error: `FAILED: ${String(e.message).slice(0, 200)}` });
    }
    const deleted = await deleteResult();
    const left = await page.locator('[data-wb-actions] a[download]').count();
    const stage = await page.evaluate(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage);
    record({ kind: 'control', name: 'Delete result', deleted, downloadsLeft: left, stage });
  }
}

// ---------- C. invalid corpus ----------
const invalidFixtures = ['protected.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf'];
await gotoApp();
for (const fixture of invalidFixtures) {
  phase = `invalid:${fixture}`;
  await chooseFile(fixture);
  const run = await runTool();
  record({ kind: 'invalid', fixture, error: run.err, meta: run.meta, status: run.status, downloads: run.links });
  if (!run.err) {
    // a download appeared for an invalid file: save it for inspection
    const saved = await saveDownload(`invalid-${fixture.replace(/\.pdf$/i, '')}`);
    record({ kind: 'invalid', fixture, unexpectedDownload: saved.name });
  }
}

// ---------- D. more controls on a 3-page result ----------
phase = 'controls:simple-3p';
await gotoApp();
await chooseFile('simple-3p.pdf');
const run = await runTool();
record({ kind: 'control', name: 'rerun simple-3p', error: run.err, meta: run.meta });
if (!run.err) {
  // zoom controls
  const zoomState = async () => page.evaluate(() => {
    const el = document.querySelector('[data-wb-preview] .pdf-page, [data-wb-preview] canvas, [data-wb-preview] .preview-paper');
    const r = el?.getBoundingClientRect();
    return { width: r ? Math.round(r.width) : null, zoomLabel: document.querySelector('[data-wb-preview] [data-zoom-label], [data-wb-preview] .zoom-label')?.textContent?.trim() || null };
  });
  const before = await zoomState();
  await page.locator('[aria-label="Zoom in"]').first().click();
  await page.waitForTimeout(300);
  const afterIn = await zoomState();
  await page.locator('[aria-label="Zoom out"]').first().click();
  await page.waitForTimeout(300);
  const afterOut = await zoomState();
  await page.locator('[aria-label="Fit to width"]').first().click();
  await page.waitForTimeout(300);
  const afterFit = await zoomState();
  record({ kind: 'control', name: 'zoom in/out/fit', before, afterIn, afterOut, afterFit });

  // Export As JPG (3 pages -> zip)
  try {
    await page.getByRole('button', { name: 'Export As' }).first().click();
    const [zip] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      page.getByRole('menuitem', { name: 'Image (.jpg)' }).click(),
    ]);
    record({ kind: 'control', name: 'Export As -> Image (.jpg)', download: zip.suggestedFilename(), status: (await page.locator('[data-wb-status]').first().innerText()).trim() });
  } catch (e) {
    record({ kind: 'control', name: 'Export As -> Image (.jpg)', error: `FAILED: ${String(e.message).slice(0, 200)}` });
  }

  // Print 3 pages
  try {
    await page.locator('[aria-label^="Print result"]').first().click();
    await page.waitForFunction(() => /Print dialog requested|print/i.test(document.querySelector('[data-wb-status]')?.textContent || ''), null, { timeout: 60000 });
    record({ kind: 'control', name: 'Print result (3 pages)', status: (await page.locator('[data-wb-status]').first().innerText()).trim() });
  } catch (e) {
    record({ kind: 'control', name: 'Print result (3 pages)', error: `FAILED: ${String(e.message).slice(0, 200)}` });
  }

  // Upload again -> one-page
  try {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 10000 }),
      page.getByRole('button', { name: 'Upload again' }).first().click(),
    ]);
    await chooser.setFiles(path.join(CORPUS, 'one-page.pdf'));
    await page.waitForTimeout(1500);
    record({ kind: 'control', name: 'Upload again', fileLabel: (await page.locator('[data-wb-file-label]').first().innerText().catch(() => '')).trim(), downloadsNow: await page.locator('[data-wb-actions] a[download]').count() });
  } catch (e) {
    record({ kind: 'control', name: 'Upload again', error: `FAILED: ${String(e.message).slice(0, 200)}` });
  }
}

// print guard on a 60-page result (>30 pages)
phase = 'controls:sixty-pages-print';
await gotoApp();
await chooseFile('sixty-pages.pdf');
const run60 = await runTool();
if (!run60.err) {
  try {
    await page.locator('[aria-label^="Print result"]').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-wb-error]')?.hidden, null, { timeout: 60000 });
    record({ kind: 'control', name: 'Print result (60 pages)', error: (await errorBox().innerText().catch(() => '')).trim(), status: (await page.locator('[data-wb-status]').first().innerText()).trim() });
  } catch (e) {
    record({ kind: 'control', name: 'Print result (60 pages)', error: `FAILED: ${String(e.message).slice(0, 200)}` });
  }
}

// ---------- E. landing route functional ----------
phase = 'landing';
await page.goto(`${BASE}/pdf-tools/pdf-reverse/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await chooseFile('simple-3p.pdf');
const landRun = await runTool();
if (!landRun.err) {
  const saved = await saveDownload('landing-simple-3p');
  const orig = await pdfInfo(path.join(CORPUS, 'simple-3p.pdf'));
  const out = await pdfInfo(saved.dest);
  record({ kind: 'landing', outcome: 'download', filename: saved.name, meta: landRun.meta, issues: compareReversed(orig, out) });
} else {
  record({ kind: 'landing', outcome: 'error', error: landRun.err, meta: landRun.meta });
}

// ---------- F. layout matrix ----------
const layoutContext = await browser.newContext({ acceptDownloads: true });
const lp = await layoutContext.newPage();
const lEvents = [];
lp.on('console', (m) => { if (m.type() === 'error') lEvents.push(`console: ${m.text().slice(0, 300)}`); });
lp.on('pageerror', (e) => lEvents.push(`pageerror: ${String(e.message).slice(0, 300)}`));
lp.on('requestfailed', (r) => lEvents.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

async function layoutState(label, shot) {
  const data = await lp.evaluate(() => {
    const vw = window.innerWidth;
    const overflow = document.documentElement.scrollWidth - vw;
    const controls = [];
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) continue;
      if (el.matches('button, a, input, select, textarea, [role=menuitem], label')) controls.push({ el, r });
      if (r.right > vw + 1 || r.left < -1) offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    }
    const overlaps = [];
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 4 && y > 4) overlaps.push({ a: (a.el.innerText || a.el.getAttribute('aria-label') || a.el.tagName).trim().slice(0, 30), b: (b.el.innerText || b.el.getAttribute('aria-label') || b.el.tagName).trim().slice(0, 30), area: Math.round(x * y) });
    }
    return { vw, overflow, offenderCount: offenders.length, offenders: offenders.slice(0, 10), overlaps: overlaps.slice(0, 10) };
  });
  await lp.screenshot({ path: path.join(OUT, 'shots', `${shot}.png`), fullPage: true });
  record({ kind: 'layout', label, viewport: data.vw, overflow: data.overflow, offenderCount: data.offenderCount, offenders: data.offenders, overlaps: data.overlaps });
}

for (const [width, height] of [[1440, 1000], [390, 844]]) {
  const suffix = width === 1440 ? 'desktop' : 'mobile';
  await lp.setViewportSize({ width, height });
  for (const [route, routeName] of [['/app/pdf-reverse/', 'app'], ['/pdf-tools/pdf-reverse/', 'landing']]) {
    await lp.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await lp.waitForTimeout(500);
    await layoutState(`${routeName} initial ${suffix}`, `layout-${routeName}-initial-${suffix}`);
    await lp.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'one-page.pdf'));
    await lp.waitForTimeout(1800);
    await layoutState(`${routeName} workspace ${suffix}`, `layout-${routeName}-workspace-${suffix}`);
    await lp.locator('[data-wb-run]').first().click();
    await lp.waitForSelector('[data-wb-actions] a[download]', { timeout: 120000 });
    await lp.waitForTimeout(800);
    await layoutState(`${routeName} result ${suffix}`, `layout-${routeName}-result-${suffix}`);
  }
}
record({ kind: 'layout-console', events: lEvents });

record({ kind: 'events', events });
await writeFile(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
console.log('DONE');
