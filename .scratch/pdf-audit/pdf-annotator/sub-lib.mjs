import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.resolve(here, '../../..');
export const corpus = path.join(repo, '.scratch/pdf-edge-corpus/files');
export const BASE = 'http://127.0.0.1:4361';
export const DESKTOP = { width: 1440, height: 1000 };
export const MOBILE = { width: 390, height: 844 };

export async function launch(options = {}) {
  return chromium.launch(options);
}

export async function newPage(browser, viewport = DESKTOP) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const issues = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => issues.pageErrors.push(String(err).split('\n')[0]));
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    issues.failedRequests.push(`${req.method()} ${req.url()} ${failure ? failure.errorText : ''}`);
  });
  return { context, page, issues };
}

export async function pick(page, filePath) {
  await page.locator('[data-picker]').setInputFiles(filePath);
}

export async function waitReady(page, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const workspaceOpen = await page
      .locator('[data-workspace]')
      .evaluate((el) => !el.hidden)
      .catch(() => false);
    if (workspaceOpen) return { state: 'workspace', error: '' };
    const pickErr = (await page.locator('[data-pick-error]').textContent().catch(() => ''))?.trim();
    if (pickErr) return { state: 'pick-error', error: pickErr };
    await page.waitForTimeout(120);
  }
  return { state: 'timeout', error: '' };
}

export async function sheetReady(page, timeout = 30000) {
  try {
    await page.locator('[data-sheet] canvas').first().waitFor({ state: 'visible', timeout });
    return true;
  } catch {
    return false;
  }
}

export async function placeNote(page, text) {
  await page.getByLabel('Note', { exact: true }).check();
  await page.locator('[data-note]').fill(text);
  const overlay = page.locator('[data-overlay]');
  const box = await overlay.boundingBox();
  await overlay.click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
}

export async function saveAndDownload(page, timeout = 120000) {
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  const error = page.locator('[data-error]');
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await link.isVisible().catch(() => false)) {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), link.click()]);
      return { ok: true, path: await download.path(), suggested: download.suggestedFilename() };
    }
    const err = (await error.textContent().catch(() => ''))?.trim();
    if (err) return { ok: false, error: err };
    await page.waitForTimeout(200);
  }
  return { ok: false, error: 'timeout waiting for save' };
}

export async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    let paintOps = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const content = await pg.getTextContent();
      pages.push(content.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' '));
      if (i === 1) {
        const ops = await pg.getOperatorList();
        const byCode = new Map(Object.entries(OPS).map(([name, code]) => [code, name]));
        for (let j = 0; j < ops.fnArray.length; j++) {
          if (byCode.get(ops.fnArray[j]) === 'constructPath') paintOps.push(ops.argsArray[j]?.[0]);
        }
      }
    }
    return { pageCount: doc.numPages, pages, paintOps };
  } finally {
    await task.destroy();
  }
}

export async function overflow(page) {
  return page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - window.innerWidth,
    body: document.body.scrollWidth - window.innerWidth,
  }));
}

export async function shot(page, name) {
  await page.screenshot({ path: path.join(here, 'shots', name) }).catch(() => {});
}
