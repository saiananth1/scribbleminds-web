// Audit: pdf-to-text (WorkbenchWorkflow tool, suite 'pdf')
// Routes: /pdf-tools/pdf-to-text/ (landing) and /app/pdf-to-text/ (app)
// Server must already be running at BASE. This script never starts/stops it.
import { chromium } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-text';

const failures = [];
const notes = [];
const consoleLog = [];
const requestLog = [];
let stepLabel = 'init';

function recordFail(title, detail) {
  failures.push({ title, step: stepLabel, ...detail });
  console.log(`FAIL [${stepLabel}] ${title}: ${JSON.stringify(detail)}`);
}
function recordNote(msg) {
  notes.push(`[${stepLabel}] ${msg}`);
  console.log(`NOTE [${stepLabel}] ${msg}`);
}

// ---------- independent expectation from pdfjs in Node ----------
async function extractExpected(file) {
  const data = new Uint8Array(await readFile(path.join(CORPUS, file)));
  const task = getDocument({ data: new Uint8Array(data), useSystemFonts: true, stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
        .replace(/\s+/g, ' ').trim());
    }
    const words = pages.join(' ').trim().split(/\s+/).filter(Boolean).length;
    return {
      pages,
      words,
      full: pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n'),
      meta: `Extracted ${words.toLocaleString('en')} word${words === 1 ? '' : 's'} from ${pages.length.toLocaleString('en')} page${pages.length === 1 ? '' : 's'}.`,
    };
  } finally {
    await task.destroy();
  }
}

const ACCEPTED = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf',
];
const EMPTY_TEXT = ['scanned.pdf'];
const INVALID = ['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf', 'unicode.txt'];

// ---------- browser helpers ----------
async function openLanding(page) {
  await page.goto(`${BASE}/pdf-tools/pdf-to-text/`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-workbench-tool]').waitFor({ timeout: 30_000 });
}

async function selectFile(page, file) {
  const full = path.isAbsolute(file) ? file : path.join(CORPUS, file);
  const name = path.basename(full);
  await page.locator('input[type=file][data-wb-file]').setInputFiles(full);
  // label updates only once the workbench JS is hydrated and the change listener ran
  await page.waitForFunction((n) => {
    const label = document.querySelector('[data-wb-file-label]');
    return Boolean(label && label.textContent && label.textContent.includes(n));
  }, name, { timeout: 15_000 });
}

async function waitOutcome(page) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const errShown = err && !err.hidden && err.textContent.trim();
    const metaShown = meta && !meta.hidden && meta.textContent.trim();
    return Boolean(errShown || metaShown);
  }, null, { timeout: 120_000 });
  await page.waitForFunction(() => {
    const btn = document.querySelector('[data-wb-run]');
    return btn && !btn.disabled;
  }, null, { timeout: 120_000 });
}

async function readResult(page) {
  return page.evaluate(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const pre = document.querySelector('[data-wb-output] .wb-pre');
    const links = [...document.querySelectorAll('[data-wb-actions] a')].map((a) => ({
      label: a.getAttribute('aria-label'), text: a.textContent, download: a.getAttribute('download'),
    }));
    const buttons = [...document.querySelectorAll('[data-wb-actions] button')].map((b) => b.textContent);
    return {
      error: err && !err.hidden ? err.textContent : '',
      meta: meta && !meta.hidden ? meta.textContent : '',
      text: pre ? pre.textContent : null,
      links,
      buttons,
      status: document.querySelector('[data-wb-status]')?.textContent ?? '',
    };
  });
}

async function downloadContent(page, linkLocator) {
  const [download] = await Promise.all([page.waitForEvent('download'), linkLocator.click()]);
  const file = await download.path();
  return { filename: download.suggestedFilename(), content: await readFile(file, 'utf8') };
}

async function copyContent(page) {
  const btn = page.getByRole('button', { name: 'Copy output' });
  await btn.click();
  return page.evaluate(() => navigator.clipboard.readText());
}

// horizontal overflow probe: document scroll width + visible elements sticking out
async function overflowProbe(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.right <= vw + 1) continue;
      let p = el.parentElement;
      let clipped = false;
      while (p && p !== document.documentElement) {
        const pcs = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(pcs.overflowX) && p.getBoundingClientRect().right <= vw + 1) { clipped = true; break; }
        p = p.parentElement;
      }
      if (!clipped) offenders.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className?.baseVal ?? el.className).trim().split(/\s+/).slice(0, 3).join('.')} right=${Math.round(r.right)}`);
    }
    return {
      vw,
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      offenders: [...new Set(offenders)].slice(0, 12),
    };
  });
}

async function layoutCheck(page, label, { shot = false } = {}) {
  const probe = await overflowProbe(page);
  const ok = probe.scrollWidth <= probe.vw + 1 && probe.bodyScrollWidth <= probe.vw + 1;
  if (!ok) {
    const file = path.join(OUT, `overflow-${label.replace(/[^a-z0-9]+/gi, '-')}.png`);
    await page.screenshot({ path: file, fullPage: false });
    recordFail(`Horizontal overflow at ${label}`, { ...probe, screenshot: file });
  } else if (probe.offenders.length) {
    recordNote(`no page overflow at ${label}, but elements extend past viewport: ${probe.offenders.join(' | ')}`);
  } else {
    console.log(`ok   layout ${label} (no horizontal overflow)`);
  }
  if (shot) {
    await page.screenshot({ path: path.join(OUT, `shot-${label.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: false });
  }
}

// ---------- main ----------
const browser = await chromium.launch();
try {
  await mkdir(OUT, { recursive: true });
  const expected = {};
  for (const f of [...ACCEPTED, ...EMPTY_TEXT]) expected[f] = await extractExpected(f);

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await desktop.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await desktop.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleLog.push({ step: stepLabel, kind: 'console.error', text: m.text() });
  });
  page.on('pageerror', (e) => consoleLog.push({ step: stepLabel, kind: 'pageerror', text: e.message }));
  page.on('requestfailed', (r) => requestLog.push({ step: stepLabel, url: r.url(), failure: r.failure()?.errorText }));
  page.on('response', (r) => { if (r.status() >= 400) requestLog.push({ step: stepLabel, url: r.url(), status: r.status() }); });

  // --- landing initial layout desktop ---
  stepLabel = 'landing-initial-desktop';
  await openLanding(page);
  await layoutCheck(page, 'landing-initial-desktop', { shot: true });
  const landingTitle = await page.title();
  console.log(`info landing title: ${JSON.stringify(landingTitle)}`);

  // --- every accepted corpus PDF through the real controls ---
  for (const file of ACCEPTED) {
    stepLabel = `run-${file}`;
    await openLanding(page);
    await selectFile(page, file);
    await page.locator('[data-wb-run]').click();
    await waitOutcome(page);
    const res = await readResult(page);
    const exp = expected[file];
    if (res.error) {
      recordFail(`${file} was refused`, { error: res.error, meta: res.meta });
      continue;
    }
    if (res.meta !== exp.meta) recordFail(`${file} meta mismatch`, { expected: exp.meta, actual: res.meta });
    if (res.text !== exp.full) {
      recordFail(`${file} extracted text mismatch`, {
        expectedPreview: exp.full.slice(0, 300), actualPreview: String(res.text).slice(0, 300),
        expectedLength: exp.full.length, actualLength: String(res.text ?? '').length,
      });
    }
    const stem = file.replace(/\.pdf$/i, '');
    const expectedLabel = `Download ${stem}.txt`;
    const dl = res.links.find((l) => l.label === expectedLabel);
    if (!dl) recordFail(`${file} missing download link`, { links: res.links, buttons: res.buttons });
    else {
      const got = await downloadContent(page, page.locator(`[data-wb-actions] a[aria-label="${expectedLabel}"]`));
      if (got.filename !== `${stem}.txt`) recordFail(`${file} download filename`, { expected: `${stem}.txt`, actual: got.filename });
      if (got.content !== exp.full) recordFail(`${file} download content mismatch`, { actualLength: got.content.length, expectedLength: exp.full.length });
    }
    if (!res.buttons.includes('Copy output')) recordFail(`${file} missing Copy output button`, { buttons: res.buttons });
    else if (['simple-3p.pdf', 'tables.pdf', 'scanned.pdf'].includes(file)) {
      const clip = await copyContent(page);
      if (clip !== exp.full) recordFail(`${file} clipboard content mismatch`, { actualLength: clip.length, expectedLength: exp.full.length });
    }
    console.log(`ok   ${file}: ${res.meta}`);
  }

  // --- simple-3p explicit page-heading check ---
  stepLabel = 'simple-3p-headings';
  await openLanding(page);
  await selectFile(page, 'simple-3p.pdf');
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);
  {
    const res = await readResult(page);
    for (const heading of ['Simple page 1', 'Simple page 2', 'Simple page 3']) {
      if (!String(res.text).includes(heading)) recordFail(`simple-3p missing heading ${heading}`, { text: res.text });
    }
    if ((String(res.text).match(/--- Page \d ---/g) ?? []).length !== 3) recordFail('simple-3p page headers', { text: res.text });
  }

  // --- scanned: documented no-text behavior ---
  stepLabel = 'scanned-no-text';
  await openLanding(page);
  await selectFile(page, 'scanned.pdf');
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);
  {
    const res = await readResult(page);
    const exp = expected['scanned.pdf'];
    if (res.error) recordFail('scanned.pdf errored instead of empty-text success', { error: res.error });
    else {
      if (res.meta !== exp.meta) recordFail('scanned.pdf meta', { expected: exp.meta, actual: res.meta });
      if (res.text !== exp.full) recordFail('scanned.pdf output', { expected: JSON.stringify(exp.full), actual: JSON.stringify(res.text) });
      const dl = res.links.find((l) => l.label === 'Download scanned.txt');
      if (!dl) recordFail('scanned.pdf missing download', { links: res.links });
      else {
        const got = await downloadContent(page, page.locator('[data-wb-actions] a[aria-label="Download scanned.txt"]'));
        if (got.content !== exp.full) recordFail('scanned.pdf download', { actual: JSON.stringify(got.content), expected: JSON.stringify(exp.full) });
      }
    }
  }

  // --- page ranges: this tool exposes no page-range field; assert that ---
  stepLabel = 'page-ranges';
  await openLanding(page);
  {
    const rangeInputs = await page.locator('input[name*="page" i], input[id*="page" i], input[placeholder*="page" i], input[placeholder*="range" i]').count();
    if (rangeInputs > 0) recordNote(`found ${rangeInputs} page-range-looking inputs (tool registry declares only a file field)`);
    else notes.push('page ranges: N/A - pdf-to-text exposes only a file field (no page-range input); 5-2/0/999/abc cannot be submitted');
    console.log('info page ranges: N/A (no page-range input on this tool)');
  }

  // --- invalid inputs ---
  const expectedErrors = {
    'corrupt.pdf': 'Invalid PDF structure.',
    'zero-byte.pdf': 'The PDF file is empty, i.e. its size is zero bytes.',
    'not-a-pdf.pdf': 'Invalid PDF structure.',
    'protected.pdf': 'No password given',
  };
  for (const file of INVALID) {
    stepLabel = `invalid-${file}`;
    await openLanding(page);
    await selectFile(page, file);
    await page.locator('[data-wb-run]').click();
    await waitOutcome(page);
    const res = await readResult(page);
    if (!res.error) recordFail(`${file} was not refused`, { meta: res.meta, text: String(res.text).slice(0, 200) });
    else {
      if (expectedErrors[file] && res.error !== expectedErrors[file]) recordFail(`${file} error message`, { expected: expectedErrors[file], actual: res.error });
      if (res.links.length) recordFail(`${file} left action links after refusal`, { links: res.links });
      if (res.text !== null && res.text !== '') recordFail(`${file} left output after refusal`, { text: String(res.text).slice(0, 200) });
      console.log(`ok   ${file}: refused with ${JSON.stringify(res.error)}`);
    }
    if (file === 'unicode.txt') recordNote(`unicode.txt (not accepted by the picker) result: ${JSON.stringify(res.error || res.meta)}`);
    await layoutCheck(page, `invalid-${file.replace(/\W+/g, '-')}-desktop`);
  }

  // --- layout desktop after result ---
  stepLabel = 'layout-result-desktop';
  await openLanding(page);
  await selectFile(page, 'sixty-pages.pdf');
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);
  await layoutCheck(page, 'landing-result-sixty-desktop', { shot: true });

  // --- app route desktop: empty state, run, download ---
  stepLabel = 'app-desktop-empty';
  await page.goto(`${BASE}/app/pdf-to-text/`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-workbench-tool]').waitFor({ timeout: 30_000 });
  {
    const shells = await page.evaluate(() => [...document.querySelectorAll('.wb-shell')].map((s) => s.dataset.wbStage));
    console.log(`info app route stages: ${JSON.stringify(shells)}`);
    const runVisible = await page.locator('[data-wb-run]').isVisible();
    if (runVisible) recordFail('app empty state shows run button', { shells });
    await layoutCheck(page, 'app-empty-desktop', { shot: true });
  }
  stepLabel = 'app-desktop-run';
  await selectFile(page, 'simple-3p.pdf');
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);
  {
    const res = await readResult(page);
    const exp = expected['simple-3p.pdf'];
    if (res.error) recordFail('app route simple-3p refused', { error: res.error });
    if (res.meta !== exp.meta) recordFail('app route meta', { expected: exp.meta, actual: res.meta });
    if (res.text !== exp.full) recordFail('app route text', { expectedLength: exp.full.length, actualLength: String(res.text).length });
    if (!res.links.some((l) => l.label === 'Download simple-3p.txt')) recordFail('app route missing download', { links: res.links });
    await layoutCheck(page, 'app-result-desktop', { shot: true });
  }

  // --- mobile 390x844 ---
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true });
  await mobile.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const mpage = await mobile.newPage();
  mpage.on('console', (m) => {
    if (m.type() === 'error') consoleLog.push({ step: stepLabel, kind: 'console.error', text: m.text() });
  });
  mpage.on('pageerror', (e) => consoleLog.push({ step: stepLabel, kind: 'pageerror', text: e.message }));
  mpage.on('requestfailed', (r) => requestLog.push({ step: stepLabel, url: r.url(), failure: r.failure()?.errorText }));
  mpage.on('response', (r) => { if (r.status() >= 400) requestLog.push({ step: stepLabel, url: r.url(), status: r.status() }); });

  stepLabel = 'mobile-landing-initial';
  await openLanding(mpage);
  await layoutCheck(mpage, 'landing-initial-mobile', { shot: true });

  stepLabel = 'mobile-run-simple';
  await openLanding(mpage);
  await selectFile(mpage, 'simple-3p.pdf');
  await layoutCheck(mpage, 'landing-selected-mobile');
  await mpage.locator('[data-wb-run]').click();
  await waitOutcome(mpage);
  {
    const res = await readResult(mpage);
    const exp = expected['simple-3p.pdf'];
    if (res.error) recordFail('mobile simple-3p refused', { error: res.error });
    if (res.meta !== exp.meta) recordFail('mobile simple-3p meta', { expected: exp.meta, actual: res.meta });
    if (res.text !== exp.full) recordFail('mobile simple-3p text', { expectedLength: exp.full.length, actualLength: String(res.text).length });
    await layoutCheck(mpage, 'landing-result-mobile', { shot: true });
  }

  stepLabel = 'mobile-run-tables';
  await openLanding(mpage);
  await selectFile(mpage, 'tables.pdf');
  await mpage.locator('[data-wb-run]').click();
  await waitOutcome(mpage);
  {
    const res = await readResult(mpage);
    const exp = expected['tables.pdf'];
    if (res.error) recordFail('mobile tables refused', { error: res.error });
    if (res.text !== exp.full) recordFail('mobile tables text', { expectedLength: exp.full.length, actualLength: String(res.text).length });
    await layoutCheck(mpage, 'landing-result-tables-mobile');
  }

  stepLabel = 'mobile-app-empty';
  await mpage.goto(`${BASE}/app/pdf-to-text/`, { waitUntil: 'domcontentloaded' });
  await mpage.locator('[data-workbench-tool]').waitFor({ timeout: 30_000 });
  await layoutCheck(mpage, 'app-empty-mobile', { shot: true });

  stepLabel = 'mobile-app-run';
  await selectFile(mpage, 'sixty-pages.pdf');
  await mpage.locator('[data-wb-run]').click();
  await waitOutcome(mpage);
  {
    const res = await readResult(mpage);
    const exp = expected['sixty-pages.pdf'];
    if (res.error) recordFail('mobile app sixty-pages refused', { error: res.error });
    if (res.meta !== exp.meta) recordFail('mobile app sixty meta', { expected: exp.meta, actual: res.meta });
    if (res.text !== exp.full) recordFail('mobile app sixty text', { expectedLength: exp.full.length, actualLength: String(res.text).length });
    await layoutCheck(mpage, 'app-result-sixty-mobile', { shot: true });
  }

  await mobile.close();
  await desktop.close();
} finally {
  await browser.close();
}

// ---------- console / request noise ----------
if (consoleLog.length) {
  console.log(`\nraw console/pageerror entries (${consoleLog.length}):`);
  consoleLog.forEach((e) => console.log(`  [${e.step}] ${e.kind}: ${e.text.slice(0, 300)}`));
}
const unexpectedConsole = consoleLog.filter((e) => !/Download the PDF file failed|InvalidPDFException|PasswordException/i.test(e.text));
const unexpectedRequests = requestLog.filter((r) => !/favicon/i.test(r.url));
if (unexpectedConsole.length) {
  console.log(`\nconsole/pageerror entries (${unexpectedConsole.length}):`);
  unexpectedConsole.forEach((e) => console.log(`  [${e.step}] ${e.kind}: ${e.text.slice(0, 300)}`));
}
if (unexpectedRequests.length) {
  console.log(`\nfailed/4xx requests (${unexpectedRequests.length}):`);
  unexpectedRequests.forEach((r) => console.log(`  [${r.step}] ${r.status ?? ''} ${r.failure ?? ''} ${r.url}`));
}

console.log(`\n=== RESULT: ${failures.length} failure(s), ${notes.length} note(s) ===`);
for (const n of notes) console.log(`note: ${n}`);
if (!failures.length) console.log('PASS pdf-to-text');
else failures.forEach((f) => console.log(`FAIL: ${f.title} [${f.step}]`));
process.exitCode = failures.length ? 1 : 0;
