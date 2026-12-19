import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
export const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
export const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
export const OUT = HERE;
export const FIXTURES = path.join(HERE, 'fixtures');
export const DESKTOP = { width: 1440, height: 1000 };
export const MOBILE = { width: 390, height: 844 };

export function record(page, logs) {
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`console.${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    const url = r.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    logs.push(`requestfailed: ${url} ${r.failure()?.errorText ?? ''}`);
  });
  page.on('dialog', async (d) => {
    logs.push(`dialog(${d.type()}): ${d.message()}`);
    await d.dismiss().catch(() => {});
  });
  return logs;
}

export async function open(browser, { viewport = DESKTOP, url = `${BASE}/app/html-to-pdf/` } = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const logs = record(page, []);
  const response = await page.goto(url, { waitUntil: 'networkidle' });
  // Dev Astro toolbar overlays the page bottom and intercepts clicks.
  await page.evaluate(() => document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove()));
  return { context, page, logs, status: response?.status() };
}

export async function selectFile(page, filePath) {
  await page.setInputFiles('input[data-file]', filePath);
}

export async function readUi(page) {
  return page.evaluate(() => {
    const text = (selector) => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const results = document.querySelector('[data-results]');
    const list = document.querySelector('[data-result-list]');
    const link = list?.querySelector('a[download]');
    const menus = [...(list?.querySelectorAll('[data-compress-download-menu], [data-compress-export-menu]') ?? [])]
      .map((menu) => [...menu.querySelectorAll('button')].map((button) => button.textContent.trim()));
    const iconButtons = [...(list?.querySelectorAll('.compress-icon-btn') ?? [])].map((button) => button.getAttribute('aria-label'));
    return {
      groupError: text('[data-group-error]'),
      selectionVisible: !document.querySelector('[data-selection]')?.hidden,
      selectedFiles: [...document.querySelectorAll('[data-files] li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
      workspaceVisible: !document.querySelector('[data-generic-workspace]')?.hidden,
      previewText: text('[data-generic-preview]').slice(0, 400),
      status: text('[data-status]'),
      runDisabled: document.querySelector('[data-run]')?.disabled ?? true,
      resultsHidden: results?.hidden ?? true,
      error: text('[data-error-summary] [data-error]'),
      errorVisible: document.querySelector('[data-error-summary]')?.hasAttribute('data-visible') ?? false,
      readyText: text('[data-pdf-ready]'),
      resultListText: list?.innerText.replace(/\n+/g, ' | ').trim() ?? '',
      download: link ? { name: link.getAttribute('aria-label'), filename: link.getAttribute('download') } : null,
      menus,
      iconButtons,
      startOverVisible: !document.querySelector('.result-reset')?.hidden,
    };
  });
}

/** Wait until the run settles into either an error or a result card. */
export async function settle(page, timeout = 120000) {
  const started = Date.now();
  let ui = await readUi(page);
  while (Date.now() - started < timeout) {
    ui = await readUi(page);
    if (ui.errorVisible || !ui.resultsHidden) return ui;
    await page.waitForTimeout(200);
  }
  throw new Error(`run never settled; last ui: ${JSON.stringify(ui).slice(0, 500)}`);
}

export async function convert(page, { savePath, timeout = 120000 } = {}) {
  await page.click('[data-run]');
  const ui = await settle(page, timeout);
  const result = { ui, download: null };
  if (!ui.resultsHidden && ui.download) {
    const link = page.locator('[data-result-list] a[download]').first();
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      link.click(),
    ]);
    const target = savePath ?? path.join(OUT, `download-${Date.now()}-${download.suggestedFilename()}`);
    await download.saveAs(target);
    result.download = { suggestedFilename: download.suggestedFilename(), path: target, failure: await download.failure() };
  }
  return result;
}

/** Re-open a produced PDF with pdf-lib (structure/page sizes) and pdfjs (text). */
export async function verifyPdf(filePath) {
  const bytes = fs.readFileSync(filePath);
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes);
  const sizes = doc.getPages().map((page) => [page.getWidth(), page.getHeight()]);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  const pages = [];
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const page = await pdf.getPage(index);
    const content = await page.getTextContent();
    pages.push(content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? ' ' : '') : '').join(''));
  }
  await task.destroy();
  return { pageCount: doc.getPageCount(), sizes, pages, text: pages.join('\n') };
}

export async function layoutCheck(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflowX = doc.scrollWidth - window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1)) {
        const style = getComputedStyle(el);
        if (style.position === 'fixed') continue;
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 80),
          right: Math.round(rect.right),
          left: Math.round(rect.left),
          width: Math.round(rect.width),
        });
      }
      if (offenders.length >= 15) break;
    }
    const controls = [...document.querySelectorAll('button, a.button, input')].map((el) => {
      const rect = el.getBoundingClientRect();
      return { label: (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 60), w: Math.round(rect.width), h: Math.round(rect.height), visible: rect.width > 0 && rect.height > 0 };
    });
    return { overflowX, offenders, controls, innerWidth: window.innerWidth };
  });
}

export async function shot(page, name, fullPage = true) {
  const target = path.join(OUT, name);
  await page.screenshot({ path: target, fullPage });
  return target;
}

export function saveJson(name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));
}

export async function launch() {
  return chromium.launch();
}
