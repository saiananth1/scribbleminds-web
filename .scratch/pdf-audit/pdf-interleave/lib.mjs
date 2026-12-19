// Shared helpers for the pdf-interleave audit.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { PDFArray, PDFDocument, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CORPUS = path.resolve(HERE, '../../pdf-edge-corpus/files');
export const BASE = 'http://127.0.0.1:4361';
export const fx = (name) => path.join(CORPUS, name);
export const DESKTOP = { width: 1440, height: 1000 };
export const MOBILE = { width: 390, height: 844 };

export function watch(page, bucket) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') bucket.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => bucket.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    bucket.push(`requestfailed: ${url} (${req.failure()?.errorText})`);
  });
}

export async function pageTexts(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, ...(password ? { password } : {}) });
  const pdf = await task.promise;
  try {
    const texts = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      try {
        const content = await (await pdf.getPage(i)).getTextContent();
        texts.push(content.items
          .filter((item) => 'str' in item && item.str)
          .map((item) => item.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim());
      } catch {
        texts.push('?unreadable?');
      }
    }
    return texts;
  } finally {
    await task.destroy();
  }
}

function streamBytes(obj) {
  if (obj instanceof PDFRawStream) return Buffer.from(obj.contents);
  if (obj instanceof PDFStream) return Buffer.from(obj.getContents());
  return Buffer.alloc(0);
}

function contentsOf(doc, page) {
  const chunks = [];
  const push = (obj) => {
    if (!obj) return;
    if (obj instanceof PDFRef) return push(doc.context.lookup(obj));
    if (obj instanceof PDFArray) {
      for (let i = 0; i < obj.size(); i += 1) push(obj.get(i));
      return;
    }
    chunks.push(streamBytes(obj));
  };
  push(page.node.Contents());
  return Buffer.concat(chunks);
}

/** Per-page identity: extracted text, box size, rotation and content-stream hash. */
export async function fingerprints(bytes, password) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  let texts;
  try {
    texts = await pageTexts(bytes, password);
  } catch {
    texts = null; // encrypted or otherwise unreadable by pdf.js
  }
  return doc.getPages().map((page, i) => ({
    text: texts ? (texts[i] ?? '') : '?unreadable?',
    w: Math.round(page.getWidth() * 100) / 100,
    h: Math.round(page.getHeight() * 100) / 100,
    rot: page.getRotation().angle,
    hash: createHash('sha1').update(contentsOf(doc, page)).digest('hex').slice(0, 12),
  }));
}

const fpCache = new Map();
export async function fingerprintsOfFile(name, password) {
  const key = `${name}\u0000${password ?? ''}`;
  if (!fpCache.has(key)) fpCache.set(key, await fingerprints(await readFile(name.startsWith('/') ? name : fx(name)), password));
  return fpCache.get(key);
}

export function interleave(a, b, startWith = 'first') {
  const seqA = startWith === 'second' ? b : a;
  const seqB = startWith === 'second' ? a : b;
  const out = [];
  const max = Math.max(seqA.length, seqB.length);
  for (let i = 0; i < max; i += 1) {
    if (seqA[i]) out.push(seqA[i]);
    if (seqB[i]) out.push(seqB[i]);
  }
  return out;
}

export function firstDiff(actual, expected) {
  if (actual.length !== expected.length) return `length ${actual.length} !== ${expected.length}`;
  for (let i = 0; i < actual.length; i += 1) {
    const a = JSON.stringify(actual[i]);
    const e = JSON.stringify(expected[i]);
    if (a !== e) return `first diff @ page ${i + 1}: got ${a} expected ${e}`;
  }
  return '';
}

export async function gotoApp(page, route = '/app/pdf-interleave/') {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await page.locator('#wb-pdf-interleave-file').waitFor({ state: 'attached' });
  await page.waitForFunction(() => {
    const run = document.querySelector('[data-wb-run]');
    return run && !run.disabled;
  });
}

export async function openApp(browser, viewport = DESKTOP, route = '/app/pdf-interleave/') {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  watch(page, errors);
  await gotoApp(page, route);
  return { page, context, errors };
}

export async function chooseFiles(page, names) {
  await page.locator('#wb-pdf-interleave-file').setInputFiles(names.map((n) => (n.startsWith('/') ? n : fx(n))));
  await page.waitForFunction(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage === 'workspace');
}

export async function runTool(page) {
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const link = document.querySelector('[data-wb-actions] a[download]');
    const err = document.querySelector('[data-wb-error]');
    return Boolean(link) || Boolean(err && !err.hidden && err.textContent?.trim());
  }, null, { timeout: 180000 });
}

export async function downloadResult(page) {
  const link = page.locator('[data-wb-actions] a[download]');
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const filePath = await download.path();
  return { name: download.suggestedFilename(), bytes: await readFile(filePath) };
}

export async function errorState(page) {
  const visible = await page.locator('[data-wb-error]').isVisible().catch(() => false);
  return {
    visible,
    text: visible ? (await page.locator('[data-wb-error]').textContent()).trim() : '',
    status: (await page.locator('[data-wb-status]').textContent()).trim(),
    hasDownload: await page.locator('[data-wb-actions] a[download]').isVisible().catch(() => false),
  };
}

/** Non-white pixel counts for every rendered preview canvas. */
export async function canvasInkStats(page) {
  return page.evaluate(() => [...document.querySelectorAll('.preview-paper canvas')].map((canvas) => {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) ink += 1;
    }
    return { width, height, ink, fraction: width * height ? ink / (width * height) : 0 };
  }));
}
