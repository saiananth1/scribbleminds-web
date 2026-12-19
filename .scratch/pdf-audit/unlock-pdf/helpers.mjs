import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4361';
export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

export const out = (name) => path.join(DIR, name);

export async function choosePdf(page, filePath) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await chooser).setFiles(filePath);
}

export async function attachDiagnostics(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure()?.errorText ?? '';
    // Ignore intentional navigation aborts.
    if (!/net::ERR_ABORTED/.test(failure)) failedRequests.push(`${req.method()} ${req.url()} ${failure}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) failedRequests.push(`HTTP ${res.status()} ${res.url()}`);
  });
  return { consoleErrors, pageErrors, failedRequests };
}

export async function shot(page, name) {
  await page.screenshot({ path: out(name), fullPage: true });
  return out(name);
}

export async function overflow(page) {
  return page.evaluate(() => ({
    docScrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
}
