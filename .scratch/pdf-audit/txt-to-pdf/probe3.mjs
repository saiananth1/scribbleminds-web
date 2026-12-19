import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const DOWNLOADS = '.scratch/pdf-audit/txt-to-pdf/downloads';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const p = await doc.getPage(i);
    const c = await p.getTextContent();
    pages.push(c.items.flatMap((item) => ('str' in item ? [{ str: item.str, x: item.transform[4], y: item.transform[5], w: item.width }] : [])));
  }
  const count = doc.numPages;
  await task.destroy();
  return { count, pages };
}

for (const f of ['wide-200-csv.pdf', 'complex-md.pdf', 'long-line.pdf', 'quoted-multiline-csv.pdf', 'exact-2400-lines.pdf', 'bom-csv.pdf']) {
  const pdf = await readPdf(await readFile(path.join(DOWNLOADS, f)));
  let maxRight = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxY = 0;
  for (const items of pdf.pages) {
    for (const i of items) {
      maxRight = Math.max(maxRight, i.x + i.w);
      minX = Math.min(minX, i.x);
      minY = Math.min(minY, i.y);
      maxY = Math.max(maxY, i.y);
    }
  }
  console.log(`extents ${f}: pages=${pdf.count} minX=${minX} maxRight=${maxRight.toFixed(2)} (right margin ${612 - 36}) minY=${minY} maxY=${maxY}`);
}

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function choose(content) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name: 'boundary.txt', mimeType: 'text/plain', buffer: Buffer.from(content) });
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 120_000 });
  return {
    error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    links: await page.locator('[data-results] a[download]').count(),
  };
}

for (const [label, content] of [
  ['2400 no newline', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n')],
  ['2400 + newline', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n') + '\n'],
  ['2399 + newline', Array.from({ length: 2399 }, (_, i) => `Line ${i + 1}`).join('\n') + '\n'],
  ['1 line + 100 blank lines', 'x' + '\n'.repeat(100)],
]) {
  await goto();
  await choose(content);
  const result = await convert();
  console.log(`boundary ${label}:`, JSON.stringify(result));
}

console.log('log:', log);
await browser.close();
