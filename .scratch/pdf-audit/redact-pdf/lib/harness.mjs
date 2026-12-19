// Shared Playwright helpers for the redact-pdf audit.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

export const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4361';
export const OUT = '.scratch/pdf-audit/redact-pdf';
export const CORPUS = '.scratch/pdf-edge-corpus/files';

export function corpus(name) {
  return `${CORPUS}/${name}.pdf`;
}

export async function launch(viewport = { width: 1440, height: 1000 }) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const issues = [];
  page.on('console', (message) => {
    if (message.type() === 'error') issues.push({ kind: 'console.error', text: message.text().slice(0, 500) });
  });
  page.on('pageerror', (error) => issues.push({ kind: 'pageerror', text: String(error).slice(0, 500) }));
  page.on('requestfailed', (request) => {
    issues.push({ kind: 'requestfailed', text: `${request.method()} ${request.url()} ${request.failure()?.errorText ?? ''}`.slice(0, 500) });
  });
  return { browser, context, page, issues };
}

export async function shot(page, name) {
  await mkdir(OUT, { recursive: true });
  const path = join(OUT, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  return path;
}

export async function openPdf(page, path, { route = '/app/redact-pdf/' } = {}) {
  if (!page.url().includes(route)) await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  await page.locator('[data-picker]').first().setInputFiles(path);
  const workspace = page.locator('[data-workspace]').first();
  const pickError = page.locator('[data-pick-error]').first();
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (await workspace.isVisible().catch(() => false)) return { accepted: true };
    const error = (await pickError.textContent().catch(() => ''))?.trim();
    if (error) return { accepted: false, error };
    await page.waitForTimeout(100);
  }
  return { accepted: false, error: 'timed out' };
}

export async function waitCanvas(page, pageIndex = 0) {
  const sheet = page.locator(`[data-stage] [data-page-index="${pageIndex}"]`).first();
  await sheet.scrollIntoViewIfNeeded();
  await sheet.locator('canvas').waitFor({ state: 'visible', timeout: 30_000 });
  return sheet;
}

/** Drag a normalized rect on the overlay of the given page sheet. */
export async function dragMark(page, pageIndex, rect, { steps = 8 } = {}) {
  const sheet = page.locator(`[data-stage] [data-page-index="${pageIndex}"]`).first();
  await sheet.scrollIntoViewIfNeeded();
  await sheet.locator('canvas').waitFor({ state: 'visible', timeout: 30_000 });
  const overlay = sheet.locator('.redact-overlay').first();
  // A tall sheet can be taller than the viewport: make sure the target rect is on screen.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const box = await overlay.boundingBox();
    if (!box) throw new Error(`No overlay box for page ${pageIndex}`);
    const centerY = box.y + (rect.top + rect.height / 2) * box.height;
    const delta = centerY - (await page.evaluate(() => window.innerHeight)) * 0.45;
    if (Math.abs(delta) < 40) break;
    await page.evaluate((dy) => window.scrollBy(0, dy), delta);
    await page.waitForTimeout(150);
  }
  const box = await overlay.boundingBox();
  if (!box) throw new Error(`No overlay box for page ${pageIndex}`);
  const x0 = box.x + rect.left * box.width;
  const y0 = box.y + rect.top * box.height;
  const x1 = box.x + (rect.left + rect.width) * box.width;
  const y1 = box.y + (rect.top + rect.height) * box.height;
  const viewport = page.viewportSize();
  if (y0 < 0 || y1 > viewport.height || x0 < 0 || x1 > viewport.width) {
    throw new Error(`Drag target outside viewport: (${Math.round(x0)},${Math.round(y0)})-(${Math.round(x1)},${Math.round(y1)})`);
  }
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x1, y1, { steps });
  await page.mouse.up();
  return { box, rect };
}

export async function addCoordinates(page, { left, top, width, height }) {
  const details = page.locator('details').filter({ hasText: 'Enter coordinates instead' }).first();
  if (!(await details.evaluate((node) => node.open))) await details.locator('summary').click();
  const form = page.locator('[data-coordinate-form]').first();
  for (const [label, value] of Object.entries({ left, top, width, height })) {
    if (value === undefined) continue;
    await form.getByLabel(`${label[0].toUpperCase()}${label.slice(1)} (%)`, { exact: true }).fill(String(value));
  }
  await page.getByRole('button', { name: 'Add redaction area' }).click();
}

export async function applyAndDownload(page, downloadDir = join(OUT, 'downloads')) {
  await mkdir(downloadDir, { recursive: true });
  const save = page.getByRole('button', { name: 'Apply redactions' });
  await save.click();
  const downloadLink = page.getByRole('link', { name: /Download PDF/ });
  await downloadLink.waitFor({ state: 'visible', timeout: 180_000 });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    downloadLink.click(),
  ]);
  const path = join(downloadDir, `${Date.now()}-${download.suggestedFilename()}`);
  await download.saveAs(path);
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(path);
  return { path, bytes, filename: download.suggestedFilename(), summary: (await page.locator('[data-summary]').first().textContent())?.trim() };
}

export async function layoutOverflow(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.right > width + 1) {
        const style = getComputedStyle(el);
        if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') continue;
        offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 80), right: Math.round(rect.right), width: Math.round(rect.width) });
      }
    }
    return {
      innerWidth: window.innerWidth,
      clientWidth: width,
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      horizontalScroll: document.documentElement.scrollWidth > width + 1,
      offenders: offenders.slice(0, 12),
    };
  });
}

export async function writeJson(name, value) {
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, name), JSON.stringify(value, null, 2));
}
