// Shared helpers for the sign-pdf edge-case audit.
import { chromium, webkit } from 'playwright';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, '../../..');
export const CORPUS = path.join(REPO, '.scratch/pdf-edge-corpus/files');
export const OUT = here;
export const SHOTS = path.join(here, 'shots');
export const DOWNLOADS = path.join(here, 'downloads');
export const BASE = process.env.BASE_URL || 'http://127.0.0.1:4361';
export const ROUTES = { app: '/app/sign-pdf/', landing: '/pdf-tools/sign-pdf/' };
export const DESKTOP = { width: 1440, height: 1000 };
export const MOBILE = { width: 390, height: 844 };

export async function ensureDirs() {
  for (const dir of [SHOTS, DOWNLOADS]) if (!existsSync(dir)) await mkdir(dir, { recursive: true });
}

export async function launch(engine = 'chromium') {
  return engine === 'webkit' ? webkit.launch() : chromium.launch();
}

export async function newPage(browser, viewport = DESKTOP, options = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...options });
  const page = await context.newPage();
  const problems = { consoleErrors: [], pageErrors: [], requestFailed: [], badResponses: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => problems.pageErrors.push(String(err && err.stack ? err.stack.split('\n')[0] : err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    problems.requestFailed.push(`${req.method()} ${req.url()} :: ${failure ? failure.errorText : 'unknown'}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('favicon')) problems.badResponses.push(`${res.status()} ${res.url()}`);
  });
  return { context, page, problems };
}

export function marker(problems) {
  return { c: problems.consoleErrors.length, p: problems.pageErrors.length, r: problems.requestFailed.length, b: problems.badResponses.length };
}

export function since(problems, marks) {
  return {
    consoleErrors: [...new Set(problems.consoleErrors.slice(marks.c))],
    pageErrors: [...new Set(problems.pageErrors.slice(marks.p))],
    requestFailed: [...new Set(problems.requestFailed.slice(marks.r))],
    badResponses: [...new Set(problems.badResponses.slice(marks.b))],
  };
}

export function telemetryClean(t) {
  return !t.consoleErrors.length && !t.pageErrors.length && !t.requestFailed.length && !t.badResponses.length;
}

export async function openTool(page, route = ROUTES.app) {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('[data-picker]').waitFor({ state: 'attached', timeout: 60000 });
  // Choose is server-rendered disabled and enabled once hydrated.
  await page.waitForFunction(() => {
    const btn = document.querySelector('button[data-choose]');
    return btn && !btn.disabled;
  }, null, { timeout: 60000 });
}

export async function pickPdf(page, filePath) {
  await page.locator('[data-picker]').setInputFiles(filePath);
}

export async function pickPdfBytes(page, bytes, name) {
  await page.locator('[data-picker]').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

export async function waitOpenOutcome(page, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const state = await page.evaluate(() => {
      const q = (sel) => document.querySelector(sel);
      const workspace = q('[data-workspace]');
      const pickError = q('[data-pick-error]')?.textContent?.trim() || '';
      const error = q('[data-error]')?.textContent?.trim() || '';
      const sheets = document.querySelectorAll('[data-stage] [data-page-index]').length;
      return { workspaceOpen: Boolean(workspace && !workspace.hidden), pickError, error, sheets };
    });
    if (state.pickError || state.error) return { ...state, kind: 'error', ms: Date.now() - start };
    if (state.workspaceOpen && state.sheets > 0) return { ...state, kind: 'open', ms: Date.now() - start };
    await page.waitForTimeout(150);
  }
  return { kind: 'timeout', ms: timeout, workspaceOpen: false, pickError: '', error: '', sheets: 0 };
}

export async function currentSheetInfo(page) {
  return page.evaluate(() => {
    const sheet = document.querySelector('[data-stage] [data-sheet]');
    const overlay = sheet?.querySelector('[data-overlay]');
    const position = document.querySelector('[data-sig-position]')?.textContent?.trim() || '';
    const status = document.querySelector('[data-status]')?.textContent?.trim() || '';
    const error = document.querySelector('[data-error]')?.textContent?.trim() || '';
    return {
      index: sheet ? Number(sheet.dataset.pageIndex) : null,
      pageIndexAttr: sheet?.getAttribute('data-page-index') ?? null,
      overlayBox: overlay ? (() => { const r = overlay.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })() : null,
      sheetBox: sheet ? (() => { const r = sheet.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })() : null,
      position, status, error,
    };
  });
}

// Click a sheet overlay at a fraction of its box. With sheetIndex, targets that page's sheet.
export async function clickOverlay(page, fx, fy, sheetIndex) {
  let box;
  if (sheetIndex !== undefined) {
    const sheet = page.locator(`[data-stage] [data-page-index="${sheetIndex}"]`);
    await sheet.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    box = await sheet.locator('.sign-overlay').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
  } else {
    const info = await currentSheetInfo(page);
    box = info.overlayBox;
  }
  if (!box) throw new Error('No active overlay');
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await page.waitForTimeout(200);
  return currentSheetInfo(page);
}

export async function readPdfInfo(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const numPages = doc.numPages;
  const pages = [];
  for (let i = 1; i <= numPages; i += 1) {
    const pdfPage = await doc.getPage(i);
    const viewport = pdfPage.getViewport({ scale: 1 });
    const content = await pdfPage.getTextContent();
    const ops = await pdfPage.getOperatorList();
    const images = ops.fnArray.filter((fn) => fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject).length;
    const items = content.items.filter((item) => 'str' in item && item.str.trim()).map((item) => {
      const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      return {
        str: item.str,
        transform: item.transform,
        height: item.height,
        fontName: item.fontName,
        vx, vy,
        nx: viewport.width ? vx / viewport.width : 0,
        ny: viewport.height ? vy / viewport.height : 0,
      };
    });
    pages.push({ width: viewport.width, height: viewport.height, rotation: viewport.rotation, items, images });
    pdfPage.cleanup();
  }
  await task.destroy();
  return { numPages, pages };
}

export async function tryReadPdf(bytes, password) {
  try {
    const info = await readPdfInfo(bytes, password);
    return { ok: true, numPages: info.numPages, pages: info.pages };
  } catch (error) {
    return { ok: false, name: error?.name, message: String(error?.message ?? error).slice(0, 160) };
  }
}

export function findText(info, needle) {
  const hits = [];
  info.pages.forEach((page, index) => {
    for (const item of page.items) if (item.str.includes(needle)) hits.push({ page: index + 1, ...item });
  });
  return hits;
}

export function pageHasText(info, pageNumber, needle) {
  return info.pages[pageNumber - 1]?.items.some((item) => item.str.includes(needle)) ?? false;
}

export async function saveDownload(page, trigger, label) {
  const downloadPromise = page.waitForEvent('download', { timeout: 90000 });
  await trigger.click();
  const download = await downloadPromise;
  const suggested = download.suggestedFilename();
  const target = path.join(DOWNLOADS, label ? `${label}--${suggested}` : suggested);
  await download.saveAs(target);
  return { path: target, suggested };
}

export async function screenshot(page, name) {
  await ensureDirs();
  const target = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: target, fullPage: false });
  return target;
}

export async function fullScreenshot(page, name) {
  await ensureDirs();
  const target = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: target, fullPage: true });
  return target;
}

export async function contentStream(bytes, pageIndex) {
  const { PDFDocument, PDFName } = await import('pdf-lib');
  const { inflateSync } = await import('node:zlib');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const page = doc.getPage(pageIndex);
  const contents = page.node.Contents();
  const chunks = [];
  if (contents) {
    const refs = contents.asArray ? contents.asArray() : [contents];
    for (const ref of refs) {
      const stream = doc.context.lookup(ref);
      let data = Buffer.from(stream.getContents());
      const filter = stream.dict?.get?.(PDFName.of('Filter'));
      const filters = filter?.asArray ? filter.asArray().map((f) => f.toString()) : filter ? [filter.toString()] : [];
      if (filters.includes('/FlateDecode')) data = inflateSync(data);
      chunks.push(data);
    }
  }
  return Buffer.concat(chunks).toString('latin1');
}

export async function fontBaseNames(bytes, pageIndex) {
  const { PDFDocument, PDFName, PDFDict } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const page = doc.getPage(pageIndex);
  const resources = page.node.Resources();
  const fonts = resources?.lookup?.(PDFName.of('Font'), PDFDict);
  const names = [];
  if (fonts) {
    for (const [, ref] of fonts.entries()) {
      const font = doc.context.lookup(ref);
      const base = font?.get?.(PDFName.of('BaseFont'))?.toString();
      if (base) names.push(base);
    }
  }
  return names;
}

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}
