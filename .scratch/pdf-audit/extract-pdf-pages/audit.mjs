// Functional audit for extract-pdf-pages on the shared test server.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4321';
const OUT = '.scratch/pdf-audit/extract-pdf-pages';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const DL = path.join(OUT, 'downloads');
fs.mkdirSync(DL, { recursive: true });

const log = [];
const issues = [];
function step(name, detail) {
  log.push({ name, ...detail });
  console.log(name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500));
}

async function readTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => {
      const page = await pdf.getPage(i + 1);
      const content = await page.getTextContent();
      return content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(' ').replace(/\s+/g, ' ').trim();
    }));
  } finally {
    await task.destroy();
  }
}
async function info(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  return { pages: doc.getPageCount(), sizes: doc.getPages().map((p) => `${Math.round(p.getWidth())}x${Math.round(p.getHeight())}`) };
}
const corpusBytes = (name) => fs.readFileSync(path.join(CORPUS, name));

const bucket = { consoleErrors: [], pageErrors: [], failedRequests: [], httpErrors: [], uploads: [] };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (msg) => { if (msg.type() === 'error') bucket.consoleErrors.push(msg.text()); });
page.on('pageerror', (err) => bucket.pageErrors.push(String(err)));
page.on('requestfailed', (req) => { if (req.url().startsWith(BASE)) bucket.failedRequests.push(`${req.method()} ${req.url()} ${req.failure()?.errorText}`); });
page.on('response', (res) => { if (res.url().startsWith(BASE) && res.status() >= 400) bucket.httpErrors.push(`${res.status()} ${res.url()}`); });
page.on('request', (req) => { if (req.url().startsWith(BASE) && req.method() !== 'GET') bucket.uploads.push(`${req.method()} ${req.url()}`); });
page.setDefaultTimeout(60000);

const sourceCache = new Map();
async function source(name) {
  if (!sourceCache.has(name)) {
    const bytes = corpusBytes(name);
    try {
      sourceCache.set(name, { ...(await info(bytes)), texts: await readTexts(bytes) });
    } catch {
      sourceCache.set(name, { pages: 0, sizes: [], texts: [] });
    }
  }
  return sourceCache.get(name);
}

async function openApp() {
  await page.goto(`${BASE}/app/extract-pdf-pages/`);
  await page.locator('[data-pdf-workspace="extract"]').waitFor();
}

async function loadFile(file) {
  const heroChoose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  const trigger = (await heroChoose.isVisible()) ? heroChoose : page.locator('[data-pdf-reupload]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
  await chooser.setFiles(typeof file === 'string' ? path.resolve(file) : file);
}

async function waitStatus(text, timeout = 60000) {
  await page.locator('[data-status]').filter({ hasText: text }).waitFor({ state: 'visible', timeout });
}

async function saveDownloads(prefix, indices) {
  const links = page.locator('[data-downloads] a');
  const count = await links.count();
  const targets = indices ?? Array.from({ length: count }, (_, i) => i);
  const saved = [];
  for (const i of targets) {
    const link = links.nth(i);
    let download;
    for (let attempt = 0; attempt < 2 && !download; attempt++) {
      try {
        [download] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), link.click()]);
      } catch (error) {
        if (attempt === 1) throw error;
      }
    }
    const file = path.join(DL, `${prefix}-${i}-${download.suggestedFilename()}`);
    await download.saveAs(file);
    saved.push({ index: i, file, suggested: download.suggestedFilename() });
  }
  return saved;
}

// ---------- 1. simple-3p: full control walk ----------
await openApp();
step('simple-3p: initial', {
  chooseVisible: await page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible(),
  controlsHidden: await page.locator('[data-controls]').isHidden(),
});
await loadFile(`${CORPUS}/simple-3p.pdf`);
await waitStatus('simple-3p.pdf · 3 pages');
const src3 = await source('simple-3p.pdf');
step('simple-3p: loaded', {
  status: await page.locator('[data-status]').innerText(),
  checkboxes: await page.getByRole('checkbox', { name: /Select page/ }).count(),
  runEnabled: await page.getByRole('button', { name: 'Extract selected pages', exact: true }).isEnabled(),
  radios: await page.getByRole('radio').count(),
  outputModeLegend: await page.locator('[data-output-mode] legend').innerText(),
});

await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-error]').filter({ hasText: 'Select at least one page to continue.' }).waitFor();
step('simple-3p: no selection error', { error: await page.locator('[data-error]').innerText() });

await page.getByRole('button', { name: 'Select all', exact: true }).click();
await waitStatus('3 of 3 pages selected.');
step('simple-3p: select all', {
  status: await page.locator('[data-status]').innerText(),
  selectAllDisabled: await page.getByRole('button', { name: 'Select all', exact: true }).isDisabled(),
  clearSelectionDisabled: await page.getByRole('button', { name: 'Clear page selection', exact: true }).isDisabled(),
});

await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').first().waitFor({ state: 'visible', timeout: 60000 });
const downloads1 = await saveDownloads('simple3-all-combined');
const out1 = fs.readFileSync(downloads1[0].file);
const out1info = await info(out1);
const out1texts = await readTexts(out1);
step('simple-3p: combined all', {
  suggested: downloads1.map((d) => d.suggested), pages: out1info.pages, sizes: out1info.sizes,
  texts: out1texts, sourceTexts: src3.texts, summary: await page.locator('[data-result-summary]').innerText(),
});
if (out1info.pages !== 3 || JSON.stringify(out1texts) !== JSON.stringify(src3.texts)) {
  issues.push({ title: 'Combined extract of all 3 pages wrong', detail: { out1info, out1texts, src3 } });
}

await page.getByRole('radio', { name: /Separate PDF for each chosen page/ }).check();
step('simple-3p: switch to separate', {
  resultsHidden: await page.locator('[data-results]').isHidden(),
  runVisible: await page.getByRole('button', { name: 'Extract selected pages', exact: true }).isVisible(),
});

await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').nth(2).waitFor({ state: 'visible', timeout: 60000 });
const downloads2 = await saveDownloads('simple3-separate');
const sepChecks = [];
for (const d of downloads2) {
  const bytes = fs.readFileSync(d.file);
  sepChecks.push({ suggested: d.suggested, ...(await info(bytes)), texts: await readTexts(bytes) });
}
step('simple-3p: separate', {
  count: downloads2.length, checks: sepChecks,
  zipVisible: await page.getByRole('button', { name: /Download all/i }).isVisible(),
  summary: await page.locator('[data-result-summary]').innerText(),
});
for (const [i, check] of sepChecks.entries()) {
  if (check.pages !== 1 || check.texts[0] !== src3.texts[i]) issues.push({ title: `Separate PDF ${i + 1} mismatch`, detail: { check, expected: src3.texts[i] } });
}

const [zipDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download all/i }).click()]);
const zipFile = path.join(DL, `simple3-separate-${zipDownload.suggestedFilename()}`);
await zipDownload.saveAs(zipFile);
step('simple-3p: zip', { suggested: zipDownload.suggestedFilename(), file: zipFile });

await page.getByRole('button', { name: 'Clear page selection', exact: true }).click();
await waitStatus('0 of 3 pages selected.');
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-error]').filter({ hasText: 'Select at least one page to continue.' }).waitFor();
step('simple-3p: cleared selection error', { error: await page.locator('[data-error]').innerText() });

await page.getByRole('checkbox', { name: 'Select page 2', exact: true }).check();
await waitStatus('1 of 3 pages selected.');
await page.getByRole('button', { name: 'Preview page 2' }).click();
await page.locator('[data-preview-status]').filter({ hasText: 'Page 2' }).waitFor({ timeout: 30000 }).catch(() => {});
step('simple-3p: single select + preview', {
  status: await page.locator('[data-status]').innerText(),
  drawerVisible: await page.locator('[data-preview-drawer]').isVisible(),
  previewStatus: await page.locator('[data-preview-status]').innerText(),
  zoom: await page.locator('[data-zoom]').first().innerText(),
});
// preview drawer controls
await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
const zoomAfterIn = await page.locator('[data-zoom]').first().innerText();
await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
await page.getByRole('button', { name: 'Fit width', exact: true }).click();
await page.getByRole('button', { name: 'Close preview', exact: true }).click();
step('simple-3p: preview controls', {
  zoomAfterIn,
  drawerHiddenAfterClose: await page.locator('[data-preview-drawer]').isHidden(),
});

// ---------- 2. mixed-sizes ----------
await loadFile(`${CORPUS}/mixed-sizes.pdf`);
await page.getByRole('radio', { name: /One PDF with all chosen pages/ }).check();
await waitStatus('mixed-sizes.pdf · 5 pages');
await page.getByRole('checkbox', { name: 'Select page 2', exact: true }).check();
await page.getByRole('checkbox', { name: 'Select page 5', exact: true }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').first().waitFor();
const mixedDownloads = await saveDownloads('mixed-sizes');
const mixedInfo = await info(fs.readFileSync(mixedDownloads[0].file));
const mixedTexts = await readTexts(fs.readFileSync(mixedDownloads[0].file));
const mixedSrc = await source('mixed-sizes.pdf');
step('mixed-sizes: combined 2+5', {
  suggested: mixedDownloads[0].suggested, pages: mixedInfo.pages, sizes: mixedInfo.sizes,
  expectedSizes: [mixedSrc.sizes[1], mixedSrc.sizes[4]], texts: mixedTexts, expectedTexts: [mixedSrc.texts[1], mixedSrc.texts[4]],
});
if (mixedInfo.pages !== 2 || JSON.stringify(mixedInfo.sizes) !== JSON.stringify([mixedSrc.sizes[1], mixedSrc.sizes[4]])) {
  issues.push({ title: 'mixed-sizes extract did not preserve page sizes', detail: { mixedInfo, expected: [mixedSrc.sizes[1], mixedSrc.sizes[4]] } });
}
if (JSON.stringify(mixedTexts) !== JSON.stringify([mixedSrc.texts[1], mixedSrc.texts[4]])) {
  issues.push({ title: 'mixed-sizes extract content mismatch', detail: { mixedTexts, expected: [mixedSrc.texts[1], mixedSrc.texts[4]] } });
}

// ---------- 3. rotated ----------
await loadFile(`${CORPUS}/rotated.pdf`);
await page.getByRole('radio', { name: /One PDF with all chosen pages/ }).check();
await waitStatus('rotated.pdf · 4 pages');
await page.getByRole('button', { name: 'Select all', exact: true }).click();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').first().waitFor();
const rotDownloads = await saveDownloads('rotated');
const rotInfo = await info(fs.readFileSync(rotDownloads[0].file));
const rotTexts = await readTexts(fs.readFileSync(rotDownloads[0].file));
const rotSrc = await source('rotated.pdf');
step('rotated: combined all', { pages: rotInfo.pages, sizes: rotInfo.sizes, srcSizes: rotSrc.sizes, texts: rotTexts, srcTexts: rotSrc.texts });
if (rotInfo.pages !== 4 || JSON.stringify(rotInfo.sizes) !== JSON.stringify(rotSrc.sizes)) {
  issues.push({ title: 'rotated extract changed page sizes/order', detail: { rotInfo, rotSrc } });
}

// ---------- 4. twelve-pages: non-contiguous, out-of-order clicks ----------
await loadFile(`${CORPUS}/twelve-pages.pdf`);
await page.getByRole('radio', { name: /One PDF with all chosen pages/ }).check();
await waitStatus('twelve-pages.pdf · 12 pages');
for (const n of [12, 5, 1]) await page.getByRole('checkbox', { name: `Select page ${n}`, exact: true }).check();
await waitStatus('3 of 12 pages selected.');
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').first().waitFor();
const twelveDownloads = await saveDownloads('twelve');
const twelveInfo = await info(fs.readFileSync(twelveDownloads[0].file));
const twelveTexts = await readTexts(fs.readFileSync(twelveDownloads[0].file));
const twelveSrc = await source('twelve-pages.pdf');
step('twelve: combined 1,5,12', {
  suggested: twelveDownloads[0].suggested, pages: twelveInfo.pages, sizes: twelveInfo.sizes,
  expectedSizes: [twelveSrc.sizes[0], twelveSrc.sizes[4], twelveSrc.sizes[11]],
  texts: twelveTexts, expectedTexts: [twelveSrc.texts[0], twelveSrc.texts[4], twelveSrc.texts[11]],
});
if (twelveInfo.pages !== 3 || JSON.stringify(twelveTexts) !== JSON.stringify([twelveSrc.texts[0], twelveSrc.texts[4], twelveSrc.texts[11]])) {
  issues.push({ title: 'twelve-pages non-contiguous extract wrong', detail: { twelveTexts, expected: [twelveSrc.texts[0], twelveSrc.texts[4], twelveSrc.texts[11]] } });
}

// ---------- 5. sixty-pages ----------
await loadFile(`${CORPUS}/sixty-pages.pdf`);
await waitStatus('sixty-pages.pdf · 60 pages');
await page.getByRole('button', { name: 'Select all', exact: true }).click();
await waitStatus('60 of 60 pages selected.');
await page.getByRole('radio', { name: /Separate PDF for each chosen page/ }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').nth(29).waitFor({ state: 'visible', timeout: 180000 });
await page.waitForTimeout(500);
const sixtyLinks = await page.locator('[data-downloads] a').count();
const noticeText = await page.locator('[data-results]').innerText();
step('sixty: separate cap', {
  links: sixtyLinks, summary: await page.locator('[data-result-summary]').innerText(),
  resultsText: noticeText.slice(0, 1500), hasCapNotice: /Only the first 30/.test(noticeText),
});
if (!/Only the first 30/.test(noticeText)) {
  issues.push({ title: '30-page cap in separate mode is silent', detail: { links: sixtyLinks, resultsText: noticeText.slice(0, 800) } });
}
const sixtySaved = await saveDownloads('sixty-separate', [0, 29]);
const sixtyChecks = [];
for (const d of sixtySaved) {
  const b = fs.readFileSync(d.file);
  sixtyChecks.push({ suggested: d.suggested, ...(await info(b)), texts: await readTexts(b) });
}
step('sixty: separate files check', { count: sixtySaved.length, checks: sixtyChecks });

await page.getByRole('radio', { name: /One PDF with all chosen pages/ }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').first().waitFor({ state: 'visible', timeout: 180000 });
const sixtyCombined = await saveDownloads('sixty-combined');
const sixtyInfo = await info(fs.readFileSync(sixtyCombined[0].file));
step('sixty: combined all', { suggested: sixtyCombined[0].suggested, pages: sixtyInfo.pages });
if (sixtyInfo.pages !== 60) issues.push({ title: 'sixty-pages combined output page count wrong', detail: sixtyInfo });

// start over control
await page.getByRole('button', { name: /Start over/i }).click();
step('sixty: start over', {
  status: await page.locator('[data-status]').innerText(),
  controlsHidden: await page.locator('[data-controls]').isHidden(),
  chooseVisible: await page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible(),
});

// ---------- 6. invalid fixtures ----------
for (const [name, expected] of [
  ['corrupt.pdf', /could not be opened|could not be read/i],
  ['zero-byte.pdf', /must be a nonempty PDF/i],
  ['protected.pdf', /encrypted/i],
  ['not-a-pdf.pdf', /not a readable PDF/i],
]) {
  await loadFile(`${CORPUS}/${name}`);
  const err = page.locator('[data-error]');
  await err.waitFor({ state: 'visible' });
  const text = await err.innerText();
  step(`invalid: ${name}`, { text, matchesExpected: expected.test(text), controlsHidden: await page.locator('[data-controls]').isHidden() });
  if (!expected.test(text)) issues.push({ title: `${name}: unexpected error`, detail: { text, expected: String(expected) } });
}

await loadFile({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
await page.locator('[data-error]').filter({ hasText: 'must be a nonempty PDF' }).waitFor();
step('invalid: notes.txt', { error: await page.locator('[data-error]').innerText() });

// ---------- environment ----------
step('environment', bucket);
const report = { issues, log };
fs.writeFileSync(path.join(OUT, 'audit-report.json'), JSON.stringify(report, null, 2));
console.log('ISSUES:', JSON.stringify(issues, null, 2));
await browser.close();
