import { chromium } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

export const BASE = 'http://127.0.0.1:4361';
export const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
export const SHOTS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-resize/screenshots';
export const PAPERS = {
  a4: [595, 842],
  a5: [420, 595],
  a3: [842, 1191],
  letter: [612, 792],
  legal: [612, 1008],
};

export async function launch() {
  await mkdir(SHOTS, { recursive: true });
  return chromium.launch();
}

export async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const page = await browser.newPage({ viewport });
  const events = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => {
    if (m.type() === 'error') events.consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => events.pageErrors.push(e.message));
  page.on('requestfailed', (r) => events.failedRequests.push(`${r.url()} :: ${r.failure()?.errorText}`));
  page.events = events;
  return page;
}

export function resetEvents(page) {
  page.events.consoleErrors.length = 0;
  page.events.pageErrors.length = 0;
  page.events.failedRequests.length = 0;
}

export async function loadTool(page, route) {
  const res = await page.goto(BASE + route, { waitUntil: 'networkidle' });
  return res?.status();
}

export async function pickFile(page, filePath) {
  await page.locator('input[type="file"]').first().setInputFiles(filePath);
  // Workspace transition is synchronous in the client.
  await page.waitForFunction(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage === 'workspace', null, { timeout: 15000 });
}

export async function setPaper(page, paper) {
  await page.selectOption('select[id$="-paper"]', paper);
}

export async function runTool(page, { timeout = 90000 } = {}) {
  const started = Date.now();
  await page.locator('[data-wb-run]').click();
  await Promise.race([
    page.locator('[data-wb-actions] a').first().waitFor({ state: 'visible', timeout }),
    page.locator('[data-wb-error]:not([hidden])').waitFor({ state: 'visible', timeout }),
  ]);
  await page.waitForFunction(() => {
    const run = document.querySelector('[data-wb-run]');
    return run && !run.disabled;
  }, null, { timeout: 5000 }).catch(() => {});
  const error = await page.locator('[data-wb-error]').textContent().catch(() => '');
  const errorVisible = await page.locator('[data-wb-error]').isVisible().catch(() => false);
  const links = await page.locator('[data-wb-actions] a').allTextContents().catch(() => []);
  return { elapsedMs: Date.now() - started, error: errorVisible ? (error ?? '').trim() : '', links };
}

export async function downloadResult(page) {
  const link = page.locator('[data-wb-actions] a').first();
  const dlPromise = page.waitForEvent('download', { timeout: 15000 });
  await link.click();
  const dl = await dlPromise;
  const path = await dl.path();
  const bytes = await readFile(path);
  return { filename: dl.suggestedFilename(), bytes };
}

export async function analyzePdf(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  let fields = 0;
  try { fields = doc.getForm().getFields().length; } catch {}
  return {
    pageCount: doc.getPageCount(),
    fields,
    pages: doc.getPages().map((p) => {
      const mb = p.getMediaBox();
      return { width: Math.round(mb.width), height: Math.round(mb.height), rotation: p.getRotation().angle };
    }),
  };
}

export function displayedSize(page) {
  const swap = Math.abs(page.rotation) % 180 === 90;
  return swap ? { width: page.height, height: page.width } : { width: page.width, height: page.height };
}

export function expectedSize(paper, sourcePage) {
  const [pw, ph] = PAPERS[paper];
  const d = displayedSize(sourcePage);
  return d.width > d.height ? { width: ph, height: pw } : { width: pw, height: ph };
}

export async function shot(page, name) {
  const safe = name.replace(/[^a-z0-9._-]+/gi, '_');
  const path = `${SHOTS}/${safe}.png`;
  await page.screenshot({ path, fullPage: false });
  return path;
}

export async function close(browser) {
  await browser.close();
}
