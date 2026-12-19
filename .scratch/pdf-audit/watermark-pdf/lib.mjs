// Shared helpers for the watermark-pdf audit: browser setup, log capture,
// upload/run/download driving, and pdfjs verification of stamped output.
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const ROOT = '/Users/sai/Documents/Scribbleminds';
export const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
export const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
export const OUT = path.join(ROOT, '.scratch/pdf-audit/watermark-pdf');
export const SHOTS = path.join(OUT, 'shots');
export const DL = path.join(OUT, 'downloads');
export const APP = '/app/watermark-pdf/';
export const LANDING = '/pdf-tools/watermark-pdf/';

export async function ensureDirs() {
  await mkdir(SHOTS, { recursive: true });
  await mkdir(DL, { recursive: true });
}

export async function launch() {
  return chromium.launch();
}

export function watch(page, sink) {
  page.on('console', (m) => {
    if (m.type() === 'error') sink.push({ kind: 'console.error', text: m.text().slice(0, 500), url: page.url() });
  });
  page.on('pageerror', (e) => sink.push({ kind: 'pageerror', text: e.message.slice(0, 500), url: page.url() }));
  page.on('requestfailed', (r) => sink.push({ kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText ?? ''}`.slice(0, 500), url: page.url() }));
}

export async function open(browser, { viewport = { width: 1440, height: 1000 }, route = APP, logs } = {}) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  if (logs) watch(page, logs);
  await page.goto(BASE + route, { waitUntil: 'networkidle' });
  return page;
}

export async function upload(page, file) {
  await page.locator('input[type=file]').setInputFiles(file);
}

/** Wait until either preview pages render, the file is rejected, or a preview-unavailable note appears. */
export async function waitForFileState(page, timeout = 30000) {
  await page.waitForFunction(() => {
    const preview = document.querySelector('[data-generic-preview]');
    const note = preview?.textContent ?? '';
    return document.querySelector('[data-generic-preview] .preview-paper')
      || /Preview unavailable/.test(note)
      || (document.querySelector('[data-error]')?.textContent ?? '').trim();
  }, null, { timeout }).catch(() => {});
  await page.waitForTimeout(300);
  return page.evaluate(() => ({
    previewPapers: document.querySelectorAll('[data-generic-preview] .preview-paper').length,
    previewNote: /Preview unavailable/.test(document.querySelector('[data-generic-preview]')?.textContent ?? ''),
    error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
    fileText: document.querySelector('[data-files]')?.textContent?.trim().replace(/\s+/g, ' ') ?? '',
    workspaceHidden: document.querySelector('[data-generic-workspace]')?.hidden ?? null,
  }));
}

export async function setText(page, text) {
  await page.locator('input[name=text]').fill(text);
}

export async function setOpacity(page, value) {
  const slider = page.locator('input[name=opacity]');
  await slider.evaluate((el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

/** Click Add watermark and wait for results or an error summary. */
export async function run(page, timeout = 90000) {
  const before = await page.evaluate(() => ({
    runDisabled: document.querySelector('[data-run]')?.disabled ?? null,
    status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
  }));
  if (before.runDisabled) return { ...before, outcome: 'run-disabled' };
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden
    || (document.querySelector('[data-error]')?.textContent ?? '').trim(), null, { timeout }).catch(() => {});
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({
    error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
    status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
    resultsHidden: document.querySelector('[data-results]')?.hidden ?? null,
    notes: [...document.querySelectorAll('[data-result-list] .result-note, [data-result-list] [data-result-note]')].map((n) => n.textContent.trim()),
    downloadNames: [...document.querySelectorAll('[data-result-list] a[download]')].map((a) => a.getAttribute('download')),
    fieldError: document.querySelector('[data-option-error]')?.textContent?.trim() ?? '',
  }));
  const outcome = after.error ? 'error' : after.resultsHidden === false ? 'result' : 'timeout';
  return { ...before, ...after, outcome };
}

export async function downloadFirst(page, savePath) {
  const link = page.locator('[data-result-list] a[download]').first();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  await download.saveAs(savePath);
  return { suggested: download.suggestedFilename(), path: savePath };
}

// ---------- pdf verification ----------

function mul(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export async function inputPageCount(file) {
  const bytes = await readFile(file);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  return doc.getPageCount();
}

/**
 * Verify a watermarked output: page count kept, watermark text on every page,
 * diagonal placement inside the page and near the centre, and per-page opacity.
 */
export async function verifyWatermark({ inputFile, outputFile, text, expectedOpacity }) {
  const inputBytes = await readFile(inputFile);
  const outputBytes = await readFile(outputFile);
  const problems = [];
  const inDoc = await PDFDocument.load(inputBytes, { updateMetadata: false, ignoreEncryption: true });
  const outDoc = await PDFDocument.load(outputBytes, { updateMetadata: false, ignoreEncryption: true });
  const inputPages = inDoc.getPageCount();
  if (outDoc.getPageCount() !== inputPages) problems.push(`pdf-lib page count ${outDoc.getPageCount()} != input ${inputPages}`);

  const task = getDocument({ data: new Uint8Array(outputBytes), useSystemFonts: true });
  const pages = [];
  try {
    const doc = await task.promise;
    if (doc.numPages !== inputPages) problems.push(`pdfjs page count ${doc.numPages} != input ${inputPages}`);
    const needle = text.replace(/\s+/g, ' ').trim();
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const { width: W, height: H } = vp;
      const content = await page.getTextContent();
      const items = content.items.filter((it) => 'str' in it).map((it) => {
        const t = it.transform;
        const c = mul(vp.transform, t);
        return { str: it.str, t, c, width: it.width, height: it.height };
      });
      // The stamp is the item that contains the watermark text (may share a page with other text).
      const hits = items.filter((it) => it.str.replace(/\s+/g, ' ').includes(needle));
      const record = { page: i, W: +W.toFixed(1), H: +H.toFixed(1), rotate: page.rotate, hits: hits.length };
      if (!hits.length) {
        problems.push(`page ${i}: watermark "${needle}" not found in extracted text`);
      } else {
        const hit = hits[0];
        // Direction and origin in viewport space (page /Rotate already applied).
        const angle = Math.atan2(hit.c[1], hit.c[0]) * 180 / Math.PI;
        const magnitude = Math.hypot(hit.c[0], hit.c[1]) || 1;
        const dx = hit.c[0] / magnitude;
        const dy = hit.c[1] / magnitude;
        const length = hit.width;
        const cx = hit.c[4] + (length / 2) * dx;
        const cy = hit.c[5] + (length / 2) * dy;
        record.angle = +angle.toFixed(1);
        record.cx = +cx.toFixed(1);
        record.cy = +cy.toFixed(1);
        record.length = +length.toFixed(1);
        record.size = +hit.height.toFixed(1);
        if (Math.abs(angle) < 15 || Math.abs(angle) > 45) problems.push(`page ${i}: stamp angle ${angle.toFixed(1)} is not a diagonal (~30°)`);
        const marginX = W * 0.25;
        const marginY = H * 0.25;
        if (cx < -5 || cx > W + marginX || cy < -5 || cy > H + marginY) problems.push(`page ${i}: stamp centre (${cx.toFixed(1)}, ${cy.toFixed(1)}) far outside page ${W.toFixed(1)}x${H.toFixed(1)}`);
        if (Math.abs(cx - W / 2) > W * 0.25 || Math.abs(cy - H / 2) > H * 0.25) problems.push(`page ${i}: stamp not centred (${cx.toFixed(1)}, ${cy.toFixed(1)}) vs page centre (${(W / 2).toFixed(1)}, ${(H / 2).toFixed(1)})`);
      }
      if (expectedOpacity !== undefined) {
        const ops = await page.getOperatorList();
        const cas = [];
        for (let j = 0; j < ops.fnArray.length; j += 1) {
          if (ops.fnArray[j] !== OPS.setGState) continue;
          const states = ops.argsArray[j]?.[0] ?? [];
          for (const [key, value] of states) if (key === 'ca') cas.push(value);
        }
        record.ca = cas;
        if (!cas.some((v) => Math.abs(v - expectedOpacity) < 0.001)) problems.push(`page ${i}: opacity ca ${JSON.stringify(cas)} does not include ${expectedOpacity}`);
      }
      pages.push(record);
    }
  } finally {
    await task.destroy();
  }
  return { ok: problems.length === 0, problems, pages: pages.length, inputPages };
}
