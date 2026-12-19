// Shared helpers for the merge-pdf audit.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
export const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
export const SHOTS = path.join(HERE, 'shots');
export const BASE = 'http://127.0.0.1:4361';
export const fixture = (name) => path.join(CORPUS, name);

export function watch(page, bucket) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') bucket.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => bucket.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith('data:')) return;
    bucket.push(`requestfailed: ${url} (${req.failure()?.errorText})`);
  });
}

export async function pdfInfo(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    pageCount: doc.getPageCount(),
    pages: doc.getPages().map((p) => ({
      width: Math.round(p.getWidth() * 100) / 100,
      height: Math.round(p.getHeight() * 100) / 100,
      rotation: p.getRotation().angle,
    })),
  };
}

export async function pageTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  const texts = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    texts.push(content.items
      .filter((item) => 'str' in item && item.str)
      .map((item) => item.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim());
  }
  await task.destroy();
  return texts;
}

const cache = new Map();
export async function fileInfo(name) {
  if (!cache.has(name)) {
    const bytes = await readFile(fixture(name));
    cache.set(name, { bytes, info: await pdfInfo(bytes), texts: await pageTexts(bytes) });
  }
  return cache.get(name);
}

export function expectedFrom(infos) {
  return {
    pageCount: infos.reduce((sum, f) => sum + f.info.pageCount, 0),
    texts: infos.flatMap((f) => f.texts),
    pages: infos.flatMap((f) => f.info.pages),
  };
}
