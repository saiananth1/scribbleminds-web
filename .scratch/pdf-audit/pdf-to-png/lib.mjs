import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

export const here = dirname(fileURLToPath(import.meta.url));
export const corpus = resolve(here, '../../pdf-edge-corpus/files');
export const base = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
export const outDir = resolve(here, 'out');
mkdir(outDir, { recursive: true });

export function attachLogs(page) {
  const logs = { console: [], pageerror: [], requestfailed: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.console.push(m.text()); });
  page.on('pageerror', (e) => logs.pageerror.push(e.message));
  page.on('requestfailed', (r) => logs.requestfailed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
  return logs;
}

export async function launch() {
  const browser = await chromium.launch();
  return browser;
}

export async function openPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const logs = attachLogs(page);
  return { context, page, logs };
}

export async function pickPdf(page, filePath) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles(filePath);
}

export async function waitForWorkspace(page, timeout = 30000) {
  await page.locator('[data-generic-workspace]:not([hidden])').waitFor({ timeout });
}

export async function waitForOutcome(page, timeout = 180000) {
  await page.waitForFunction(() => {
    const results = document.querySelector('[data-results]');
    const error = document.querySelector('[data-error]');
    const busy = document.querySelector('form[data-browser-tool]')?.getAttribute('aria-busy') === 'true';
    if (busy) return false;
    if (results && !results.hidden && results.querySelector('a[download]')) return true;
    return Boolean(error && error.textContent.trim());
  }, undefined, { timeout });
}

export async function errorText(page) {
  return (await page.locator('[data-error]').innerText()).trim();
}

export async function resultLinks(page) {
  return page.locator('[data-results] a[download]');
}

export async function downloadFrom(page, locator, savePath) {
  const [download] = await Promise.all([page.waitForEvent('download'), locator.click()]);
  const path = await download.path();
  const bytes = await readFile(path);
  if (savePath) await writeFile(savePath, bytes);
  return { name: download.suggestedFilename(), bytes };
}

export function readZipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = new TextDecoder();
  if (view.getUint32(0, true) !== 0x04034b50) throw new Error('Not a ZIP archive');
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= 0; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error('ZIP End Of Central Directory not found');
  const count = view.getUint16(eocd + 10, true);
  let central = view.getUint32(eocd + 16, true);
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(central, true) !== 0x02014b50) throw new Error('Bad central directory entry');
    const method = view.getUint16(central + 10, true);
    const size = view.getUint32(central + 24, true);
    const nameLength = view.getUint16(central + 28, true);
    const extraLength = view.getUint16(central + 30, true);
    const commentLength = view.getUint16(central + 32, true);
    const headerOffset = view.getUint32(central + 42, true);
    const name = text.decode(bytes.subarray(central + 46, central + 46 + nameLength));
    if (method !== 0) throw new Error(`Unsupported ZIP method ${method} for ${name}`);
    const nameInLocal = view.getUint16(headerOffset + 26, true);
    const extraInLocal = view.getUint16(headerOffset + 28, true);
    const start = headerOffset + 30 + nameInLocal + extraInLocal;
    entries.push({ name, data: bytes.subarray(start, start + size) });
    central += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const PNG_MAGIC = [137, 80, 78, 71, 13, 10, 26, 10];

export async function pngInfo(data) {
  const magic = [...data.subarray(0, 8)];
  if (PNG_MAGIC.some((value, index) => magic[index] !== value)) throw new Error(`Bad PNG magic: ${magic.join(',')}`);
  const meta = await sharp(data).metadata();
  return { width: meta.width, height: meta.height };
}

/** Mean x/y (0..1) of dark pixels, for checking where page content landed. */
export async function darkCentroid(data) {
  const { data: raw, info } = await sharp(data).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sx = 0; let sy = 0; let count = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (raw[y * info.width + x] < 128) { sx += x; sy += y; count += 1; }
    }
  }
  if (!count) return { x: NaN, y: NaN, count };
  return { x: sx / count / info.width, y: sy / count / info.height, count };
}

export function hasOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      innerWidth: window.innerWidth,
      bodyScrollWidth: document.body.scrollWidth,
      overflow: doc.scrollWidth > window.innerWidth + 1,
    };
  });
}
