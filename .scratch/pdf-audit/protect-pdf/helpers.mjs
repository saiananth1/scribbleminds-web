import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4361';
export const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
export const TOOL = '/pdf-tools/protect-pdf/';
export const APP = '/app/protect-pdf/';

export async function launch() {
  return chromium.launch();
}

export async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const problems = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => problems.pageErrors.push(String(err && err.stack ? err.stack.split('\n')[0] : err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    problems.requestFailed.push(`${req.method()} ${req.url()} :: ${failure ? failure.errorText : 'unknown'}`);
  });
  return { context, page, problems };
}

export async function openTool(page, route = TOOL) {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  await choose.waitFor({ state: 'visible', timeout: 60000 });
  // Button is server-rendered disabled and enabled once the workspace hydrates.
  await page.waitForFunction(() => {
    const btn = document.querySelector('button[data-choose]');
    return btn && !btn.disabled;
  }, null, { timeout: 60000 });
  return choose;
}

export async function pickPdf(page, filePath) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await chooser).setFiles(filePath);
}

export async function pickPdfBytes(page, bytes, name) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

export function openField(page) {
  return page.getByLabel('Open password', { exact: true });
}

export function confirmField(page) {
  return page.getByLabel('Confirm password', { exact: true });
}

export async function clickProtect(page) {
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
}

export async function waitForOutcome(page, timeout = 90000) {
  const download = page.getByRole('link', { name: /Download PDF/ });
  const alert = page.locator('[data-error-summary] [data-error]');
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await download.count() && await download.first().isVisible()) return { kind: 'download' };
    if (await alert.count() && await alert.first().isVisible()) return { kind: 'error', message: (await alert.first().innerText()).trim() };
    const fieldError = page.locator('[data-option-error]:visible').first();
    if (await fieldError.count()) return { kind: 'field-error', message: (await fieldError.innerText()).trim() };
    await page.waitForTimeout(150);
  }
  return { kind: 'timeout' };
}

export async function saveDownload(page) {
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await page.getByRole('link', { name: /Download PDF/ }).first().click();
  const download = await downloadPromise;
  const path = await download.path();
  return { download, path, suggestedFilename: download.suggestedFilename() };
}

export async function readPdf(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true, verbosity: 0 });
  try {
    const doc = await task.promise;
    return { pages: doc.numPages };
  } finally {
    await task.destroy();
  }
}

export async function tryReadPdf(bytes, password) {
  try {
    return { ok: true, ...(await readPdf(bytes, password)) };
  } catch (error) {
    return { ok: false, name: error?.name, message: error?.message };
  }
}

export async function screenshot(page, dir, name) {
  const path = `${dir}/shots/${name}.png`;
  await page.screenshot({ path, fullPage: false });
  return path;
}

export function summarizeProblems(problems) {
  return {
    consoleErrors: [...new Set(problems.consoleErrors)],
    pageErrors: [...new Set(problems.pageErrors)],
    requestFailed: [...new Set(problems.requestFailed)],
  };
}
