// Shared helpers for the split-pdf audit.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PDFDocument, PDFArray, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
export const OUT = '.scratch/pdf-audit/split-pdf';
export const CORPUS = '.scratch/pdf-edge-corpus/files';
export const DL = path.join(OUT, 'downloads');
fs.mkdirSync(DL, { recursive: true });

export const issues = [];
export function issue(title, detail) {
  issues.push({ title, detail });
  console.log('ISSUE:', title, JSON.stringify(detail).slice(0, 600));
}

// ---------- PDF inspection ----------
function pageContentHash(doc, index) {
  const page = doc.getPage(index);
  const hash = createHash('sha1');
  const push = (obj) => {
    if (!obj) return;
    if (obj instanceof PDFArray) { for (const ref of obj.asArray()) push(doc.context.lookup(ref)); return; }
    const bytes = obj instanceof PDFRawStream ? decodePDFRawStream(obj).decode() : obj.getContents();
    hash.update(Buffer.from(bytes));
  };
  push(page.node.Contents());
  return hash.digest('hex');
}

export async function pdfInfo(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  return {
    pages: doc.getPageCount(),
    sizes: doc.getPages().map((p) => `${Math.round(p.getWidth())}x${Math.round(p.getHeight())}`),
    rotations: doc.getPages().map((p) => p.getRotation().angle),
    contentHashes: doc.getPageIndices().map((i) => pageContentHash(doc, i)),
  };
}

export async function pdfTexts(bytes) {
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

const sourceCache = new Map();
export async function source(name) {
  if (!sourceCache.has(name)) {
    const file = path.isAbsolute(name) ? name : path.join(CORPUS, name);
    const bytes = fs.readFileSync(file);
    const info = await pdfInfo(bytes);
    sourceCache.set(name, { ...info, texts: await pdfTexts(bytes) });
  }
  return sourceCache.get(name);
}

// ---------- Browser session ----------
export async function open({ viewport = { width: 1440, height: 1000 }, route = '/app/split-pdf/' } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const httpErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    if (req.url().startsWith(BASE)) failedRequests.push(`${req.method()} ${req.url()} ${req.failure()?.errorText}`);
  });
  page.on('response', (res) => {
    if (res.url().startsWith(BASE) && res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
  });
  await page.goto(`${BASE}${route}`);
  return { browser, context, page, consoleErrors, pageErrors, failedRequests, httpErrors };
}

export async function checkEnvironment(session, label) {
  const bucket = {
    consoleErrors: session.consoleErrors,
    pageErrors: session.pageErrors,
    failedRequests: session.failedRequests,
    httpErrors: session.httpErrors,
  };
  console.log(`ENV ${label}:`, JSON.stringify(bucket));
  if (session.pageErrors.length) issue(`${label}: pageerror`, session.pageErrors);
  if (session.consoleErrors.length) issue(`${label}: console errors`, session.consoleErrors);
  if (session.failedRequests.length) issue(`${label}: failed requests`, session.failedRequests);
  if (session.httpErrors.length) issue(`${label}: HTTP errors`, session.httpErrors);
}

export async function loadFile(page, file) {
  const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  const uploadAgain = page.getByRole('button', { name: 'Upload again', exact: true });
  const trigger = (await choose.isVisible().catch(() => false)) ? choose : uploadAgain;
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
  await chooser.setFiles(file);
}

export const modeSelect = (page) => page.locator('select[name="mode"]');
export const perInput = (page) => page.locator('input[name="per"]');
export const rangesInput = (page) => page.locator('input[name="ranges"]');
export const runButton = (page) => page.getByRole('button', { name: 'Split PDF', exact: true });

export async function setMode(page, mode) {
  await modeSelect(page).selectOption(mode);
}
export async function setPer(page, value) {
  await perInput(page).fill(String(value));
}
export async function setRanges(page, value) {
  await rangesInput(page).fill(value);
}

export async function waitForWorkspace(page) {
  await page.locator('[data-split-assist]').waitFor({ state: 'visible' });
}

// Wait until the async page-count preview for the loaded file has settled.
export async function waitForSplitReady(page) {
  await page.waitForFunction(() => {
    const preview = document.querySelector('[data-split-preview]');
    const note = document.querySelector('[data-split-breaks-note]');
    const breaks = document.querySelectorAll('[data-split-breaks] button').length;
    return Boolean(
      (preview && preview.textContent.trim())
      || (note && !note.hidden && note.textContent.trim())
      || breaks > 0,
    );
  }, undefined, { timeout: 30000 });
}

// Wait until the loaded file's name and (optionally) its output count are shown.
export async function waitForLoaded(page, name, expectedOutputs = null) {
  await page.waitForFunction(({ name: expectedName, expected }) => {
    const meta = document.querySelector('[data-generic-meta]')?.textContent?.trim();
    if (meta !== expectedName) return false;
    if (expected === null) return true;
    const preview = document.querySelector('[data-split-preview]')?.textContent ?? '';
    return preview.startsWith(`Outputs: ${expected} `);
  }, { name, expected: expectedOutputs }, { timeout: 30000 });
}

export async function waitForResults(page, count = 1, timeout = 180000) {
  await page.locator('[data-result-list] a').nth(count - 1).waitFor({ state: 'visible', timeout });
}

export async function waitForError(page, timeout = 120000) {
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-error]');
    return el && el.textContent.trim().length > 0;
  }, undefined, { timeout });
  return (await page.locator('[data-error]').innerText()).trim();
}

export async function downloadLinks(page, prefix, indices) {
  const links = page.locator('[data-result-list] a');
  const count = await links.count();
  const targets = indices ?? Array.from({ length: count }, (_, i) => i);
  const saved = [];
  for (const i of targets) {
    const link = links.nth(i);
    let download;
    for (let attempt = 0; attempt < 2 && !download; attempt += 1) {
      try {
        [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 60000 }),
          link.click(),
        ]);
      } catch (error) {
        if (attempt === 1) throw error;
      }
    }
    const file = path.join(DL, `${prefix}-${String(i + 1).padStart(2, '0')}-${download.suggestedFilename()}`);
    await download.saveAs(file);
    saved.push({ index: i, file, suggested: download.suggestedFilename() });
  }
  return saved;
}

/*
 * Verify downloaded outputs against expected source page groups.
 * expectedGroups: e.g. [[1,2],[3]] = first output holds pages 1-2, second holds 3.
 */
export async function verifyOutputs(label, sourceName, saved, expectedGroups) {
  const src = await source(sourceName);
  const problems = [];
  if (saved.length !== expectedGroups.length) {
    problems.push(`expected ${expectedGroups.length} output files, got ${saved.length}`);
  }
  for (const [i, entry] of saved.entries()) {
    const expected = expectedGroups[i];
    if (!expected) continue;
    const bytes = fs.readFileSync(entry.file);
    const info = await pdfInfo(bytes);
    const texts = await pdfTexts(bytes);
    if (info.pages !== expected.length) problems.push(`file ${i + 1} (${entry.suggested}): ${info.pages} pages, expected ${expected.length}`);
    for (const [k, pageNo] of expected.entries()) {
      if (k >= info.pages) break;
      if (info.sizes[k] !== src.sizes[pageNo - 1]) problems.push(`file ${i + 1} page ${k + 1}: size ${info.sizes[k]}, expected source page ${pageNo} ${src.sizes[pageNo - 1]}`);
      if (info.rotations[k] !== src.rotations[pageNo - 1]) problems.push(`file ${i + 1} page ${k + 1}: rotation ${info.rotations[k]}, expected source page ${pageNo} ${src.rotations[pageNo - 1]}`);
      if ((texts[k] ?? '') !== src.texts[pageNo - 1]) problems.push(`file ${i + 1} page ${k + 1}: text “${texts[k]}”, expected source page ${pageNo} “${src.texts[pageNo - 1]}”`);
      if (info.contentHashes[k] !== src.contentHashes[pageNo - 1]) problems.push(`file ${i + 1} page ${k + 1}: content hash ${info.contentHashes[k]}, expected source page ${pageNo} ${src.contentHashes[pageNo - 1]}`);
    }
    const all = expected.flatMap((n) => src.texts[n - 1]);
    if (texts.length === expected.length && JSON.stringify(texts) !== JSON.stringify(all)) {
      // already reported per page
    }
  }
  if (problems.length) issue(`${label}: output mismatch`, problems);
  else console.log(`OK ${label}: ${saved.length} file(s), ${expectedGroups.flat().length} page(s) verified`);
  return problems;
}

export function writeReport(name, extra = {}) {
  const report = { base: BASE, issues, ...extra };
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(report, null, 2));
  console.log(`REPORT ${name}: ${issues.length} issue(s)`);
}
