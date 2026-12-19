// Shared harness for the pdf-header-footer audit.
import { chromium } from '@playwright/test';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const BASE = 'http://127.0.0.1:4361';
export const ROOT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-header-footer';
export const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
export const DOWNLOADS = path.join(ROOT, 'downloads');

export const CORPUS_PDFS = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf',
  'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
];

export async function ensureDirs() {
  await mkdir(DOWNLOADS, { recursive: true });
}

export async function launch() {
  return chromium.launch();
}

export async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const log = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') log.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => log.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith(BASE)) log.requestFailed.push(`${req.method()} ${url} ${req.failure()?.errorText ?? ''}`);
  });
  page.__log = log;
  return { context, page };
}

export async function gotoApp(page, route = '/app/pdf-header-footer/') {
  await page.goto(`${BASE}${route}`, { waitUntil: 'load' });
  await page.locator('input[type=file]').first().waitFor({ state: 'attached' });
}

export async function upload(page, filePath) {
  await page.locator('input[type=file]').first().setInputFiles(filePath);
  return waitForPreview(page);
}

// Wait until the PDF preview has papers or an error is shown.
export async function waitForPreview(page, timeout = 120000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const err = await page.locator('[data-wb-error]').evaluate((el) => ({
      visible: el.offsetParent !== null || getComputedStyle(el).position === 'fixed',
      text: el.textContent.trim(),
    })).catch(() => ({ visible: false, text: '' }));
    if (err.visible && err.text) return { ok: false, error: err.text };
    const placeholder = await page.evaluate(() => {
      const el = document.querySelector('.converter-preview-placeholder');
      if (!el || el.offsetParent === null) return '';
      return el.textContent.trim();
    }).catch(() => '');
    if (placeholder) return { ok: true, previewUnavailable: true, pageCount: 0, message: placeholder };
    const info = await page.evaluate(() => {
      const pages = document.querySelector('.preview-pages');
      const papers = document.querySelectorAll('.preview-paper');
      return { pageCount: Number(pages?.dataset.pageCount) || 0, papers: papers.length };
    }).catch(() => ({ pageCount: 0, papers: 0 }));
    if (info.papers > 0 && info.papers >= info.pageCount && info.pageCount > 0) return { ok: true, ...info };
    if (info.papers > 0 && info.pageCount === 0) return { ok: true, ...info };
    await page.waitForTimeout(200);
  }
  throw new Error('timed out waiting for preview');
}

export async function setCustomPages(page, value) {
  await page.getByLabel('Apply to').selectOption('custom');
  await page.getByLabel('Page numbers', { exact: true }).fill(value);
}

export async function runTool(page, timeout = 180000) {
  const run = page.locator('[data-wb-run]');
  await run.click();
  await page.waitForFunction(() => {
    const link = [...document.querySelectorAll('[data-wb-actions] a')].find((a) => a.offsetParent !== null);
    const err = document.querySelector('[data-wb-error]');
    const errVisible = err && err.offsetParent !== null && err.textContent.trim().length > 0;
    return Boolean(link || errVisible);
  }, null, { timeout });
  const err = page.locator('[data-wb-error]');
  const errVisible = await err.isVisible().catch(() => false);
  if (errVisible && (await err.textContent()).trim()) {
    return { ok: false, error: (await err.textContent()).trim() };
  }
  const link = page.locator('[data-wb-actions] a').first();
  await link.waitFor({ state: 'visible' });
  const meta = (await page.locator('[data-wb-meta]').textContent().catch(() => ''))?.trim() ?? '';
  const name = await link.getAttribute('download');
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const saved = path.join(DOWNLOADS, `dl_${Date.now()}_${name}`);
  await download.saveAs(saved);
  return { ok: true, meta, name: name ?? download.suggestedFilename(), path: saved, bytes: await readFile(saved) };
}

// ---------------- PDF verification ----------------

export async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => {
        if (!('str' in item) || !item.str) return [];
        const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        return [{
          text: item.str,
          x: item.transform[4],
          y: item.transform[5],
          vx,
          vy,
          size: Math.abs(item.transform[3]) || item.height,
          width: item.width ?? 0,
          height: item.height ?? 0,
          fontName: item.fontName,
        }];
      });
      const { fnArray, argsArray } = await page.getOperatorList();
      const fillColors = argsArray
        .filter((args, idx) => fnArray[idx] === OPS.setFillRGBColor && args)
        .map((args) => String(args[0]).toLowerCase());
      pages.push({ width: viewport.width, height: viewport.height, items, fillColors });
    }
    return { numPages: pdf.numPages, pages };
  } finally {
    await task.destroy();
  }
}

export function stampsOnPage(pageData, label) {
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  return pageData.items.filter((item) => norm(item.text) === norm(label));
}

export function normalizeLabel(s) {
  // Mirrors stampLabelText: non printable-ASCII becomes a space.
  return String(s).replace(/[^\x20-\x7e]/g, ' ');
}

export async function screenshot(page, name) {
  await ensureDirs();
  const file = path.join(ROOT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

export function summarizeLog(log) {
  return {
    consoleErrors: [...new Set(log.consoleErrors)],
    pageErrors: [...new Set(log.pageErrors)],
    requestFailed: [...new Set(log.requestFailed)],
  };
}
