import { chromium } from 'playwright';
import sharp from 'sharp';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

export const BASE = process.env.BASE || 'http://127.0.0.1:4361';
export const ROOT = process.cwd();
export const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-to-webp');
export const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');

export function parseZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP: end of central directory not found');
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error(`ZIP: bad central header at ${p}`);
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`ZIP: bad local header for ${name}`);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 0 ? Buffer.from(raw) : method === 8 ? zlib.inflateRawSync(raw) : null;
    entries.push({ name, method, data, uncompSize });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export async function inspectWebp(buf) {
  const magic = buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP';
  let meta = null;
  let error = '';
  if (magic) {
    try {
      const m = await sharp(buf).metadata();
      meta = { format: m.format, width: m.width, height: m.height };
    } catch (e) { error = e.message; }
  }
  return { magic, ...meta, error };
}

export async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const logs = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => logs.pageErrors.push(e.message));
  page.on('requestfailed', (r) => logs.failedRequests.push(`${r.url()} :: ${r.failure()?.errorText || ''}`));
  return { context, page, logs };
}

export async function launch() {
  return chromium.launch();
}

const COMPLETE = () => {
  const run = document.querySelector('[data-wb-run]');
  const err = document.querySelector('[data-wb-error]');
  const meta = document.querySelector('[data-wb-meta]');
  return Boolean(run && !run.disabled && (
    (err && !err.hidden && err.textContent.trim())
    || (meta && !meta.hidden && meta.textContent.trim())
    || document.querySelector('[data-wb-actions] a[download]')
  ));
};

export async function runTool(page, { file, maxPages, scale, slug = 'pdf-to-webp', timeout = 240000 }) {
  await page.goto(`${BASE}/app/${slug}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file][data-wb-file]', { state: 'attached' });
  await page.setInputFiles('input[type=file][data-wb-file]', file);
  await page.waitForSelector('[data-wb-run]', { state: 'visible' });
  await page.waitForFunction(() => {
    const run = document.querySelector('[data-wb-run]');
    return run && !run.disabled;
  }, null, { timeout: 60000 });
  if (maxPages !== undefined) await page.fill('input[name=maxPages]', String(maxPages));
  if (scale !== undefined) await page.fill('input[name=scale]', String(scale));
  await page.click('[data-wb-run]');
  await page.waitForFunction(COMPLETE, null, { timeout });
  const state = await page.evaluate(async () => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const status = document.querySelector('[data-wb-status]');
    const links = [...document.querySelectorAll('[data-wb-actions] a[download]')];
    const downloads = [];
    for (const a of links) {
      const res = await fetch(a.href);
      const bytes = new Uint8Array(await res.arrayBuffer());
      let s = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
      downloads.push({ name: a.download, size: bytes.length, b64: btoa(s) });
    }
    const imgs = [...document.querySelectorAll('[data-wb-output] img')].map((img) => ({ alt: img.alt, w: img.naturalWidth, h: img.naturalHeight }));
    return {
      error: err && !err.hidden ? err.textContent.trim() : '',
      meta: meta && !meta.hidden ? meta.textContent.trim() : '',
      status: status ? status.textContent.trim() : '',
      downloads,
      imgs,
    };
  });
  state.downloads = state.downloads.map((d) => ({ ...d, buf: Buffer.from(d.b64, 'base64') }));
  return state;
}

export async function runToolWithLogs(page, logs, opts) {
  const result = await runTool(page, opts);
  result.logs = logs;
  return result;
}

export function saveJson(name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, (k, v) => {
    if (v instanceof Buffer) return { __buf: v.length };
    return v;
  }, 2));
}
