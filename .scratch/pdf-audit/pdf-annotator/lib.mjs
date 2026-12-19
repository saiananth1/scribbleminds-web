import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.resolve(here, '../../..');
export const corpus = path.join(repo, '.scratch/pdf-edge-corpus/files');
export const BASE = 'http://127.0.0.1:4361';
export const CORPUS_PDFS = [
  'simple-3p.pdf',
  'mixed-sizes.pdf',
  'rotated.pdf',
  'images.pdf',
  'tables.pdf',
  'acroform.pdf',
  'attachment.pdf',
  'scanned.pdf',
  'one-page.pdf',
  'twelve-pages.pdf',
  'sixty-pages.pdf',
  'blank-mixed.pdf',
  'corrupt.pdf',
  'zero-byte.pdf',
  'not-a-pdf.pdf',
  'protected.pdf',
];

export async function launch(options = {}) {
  return chromium.launch(options);
}

export async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const issues = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => issues.pageErrors.push(String(err && err.stack ? err.stack.split('\n')[0] : err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    issues.failedRequests.push(`${req.method()} ${req.url()} ${failure ? failure.errorText : ''}`);
  });
  return { context, page, issues };
}

export async function pick(page, filePath) {
  await page.locator('[data-picker]').setInputFiles(filePath);
}

export async function waitReady(page, timeout = 25000) {
  // Either the workspace opens or an error appears in the pick error area.
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const workspaceOpen = await page
      .locator('[data-workspace]')
      .evaluate((el) => !el.hidden)
      .catch(() => false);
    if (workspaceOpen) {
      const err = await page.locator('[data-error]').textContent().catch(() => '');
      return { state: 'workspace', error: (err || '').trim() };
    }
    const pickErr = (await page.locator('[data-pick-error]').textContent().catch(() => ''))?.trim();
    if (pickErr) return { state: 'pick-error', error: pickErr };
    await page.waitForTimeout(150);
  }
  return { state: 'timeout', error: '' };
}

export async function sheetReady(page, timeout = 25000) {
  try {
    await page.locator('[data-sheet] canvas').first().waitFor({ state: 'visible', timeout });
    return true;
  } catch {
    return false;
  }
}

export async function saveAndDownload(page, timeout = 60000) {
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  const start = Date.now();
  const error = page.locator('[data-error]');
  while (Date.now() - start < timeout) {
    if (await link.isVisible().catch(() => false)) {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), link.click()]);
      const downloadPath = await download.path();
      return { ok: true, path: downloadPath, suggested: download.suggestedFilename() };
    }
    const err = (await error.textContent().catch(() => ''))?.trim();
    if (err) return { ok: false, error: err };
    await page.waitForTimeout(200);
  }
  return { ok: false, error: 'timeout waiting for save' };
}
