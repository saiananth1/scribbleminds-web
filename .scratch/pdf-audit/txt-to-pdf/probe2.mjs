import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/txt-to-pdf';
const DOWNLOADS = path.join(OUT, 'downloads');
await mkdir(DOWNLOADS, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function choose(name, content, mime = 'text/plain') {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: mime, buffer: Buffer.from(content) });
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 120_000 });
  return {
    error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    links: await page.locator('[data-results] a[download]').count(),
  };
}
async function download(saveAs) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  await writeFile(path.join(DOWNLOADS, saveAs), bytes);
  return bytes;
}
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

// 1. Long-line preview overflow at mobile (wait for the preview to render).
await goto();
await choose('long.txt', ('lorem ipsum dolor sit amet '.repeat(200)).trimEnd());
await page.waitForSelector('.doc-preview-pre', { timeout: 15_000 }).catch(() => {});
const preview = await page.evaluate(() => {
  const pre = document.querySelector('.doc-preview-pre');
  if (!pre) return { found: false };
  const r = pre.getBoundingClientRect();
  return { found: true, width: r.width, scrollWidth: pre.scrollWidth, clientWidth: pre.clientWidth, overflowX: getComputedStyle(pre).overflowX, docScroll: document.documentElement.scrollWidth, inner: window.innerWidth };
});
console.log('preview mobile:', JSON.stringify(preview));

// 2. Formatting checks: tabs, blank line gaps, page break, margins.
await page.setViewportSize({ width: 1440, height: 1000 });
await goto();
await choose('format.txt', 'A\tB\n\nC\n');
const fmt = await convert();
const fmtBytes = await download('format.pdf');
const fmtPdf = await readPdf(fmtBytes);
console.log('format items:', JSON.stringify(fmtPdf.pages[0]));
const tabItem = fmtPdf.pages[0].find((i) => i.str.includes('A') && i.str.includes('B'));
console.log('tab line string:', JSON.stringify(tabItem?.str), 'has four spaces:', /A {4}B/.test(tabItem?.str ?? ''));
const ys = fmtPdf.pages[0].filter((i) => i.str.trim()).map((i) => i.y);
console.log('y positions:', ys, 'gap C vs A:', ys[0] - ys[1]);

// 3. Margin extents over the corpus downloads.
const files = ['wide-200.pdf', 'complex-md.pdf', 'long-line.pdf', 'quoted-multiline.pdf', 'exact-2400.pdf'];
for (const f of files) {
  const pdf = await readPdf(await readFile(path.join(DOWNLOADS, f)));
  let maxRight = 0;
  let maxX = 0;
  let minY = Infinity;
  for (const items of pdf.pages) {
    for (const i of items) {
      maxRight = Math.max(maxRight, i.x + i.w);
      maxX = Math.max(maxX, i.x);
      minY = Math.min(minY, i.y);
    }
  }
  console.log(`extents ${f}: pages=${pdf.count} maxRight=${maxRight.toFixed(2)} (right margin at ${612 - 36}) maxX=${maxX.toFixed(2)} minY=${minY}`);
}

// 4. Controls: picker is replaced by workspace; verify the reachable set.
await goto();
await choose('controls.txt', 'controls\n');
console.log('workspace visible:', await page.locator('[data-generic-workspace]').isVisible(),
  'clear visible:', await page.locator('[data-clear]').first().isVisible(),
  'upload-again visible:', await page.getByRole('button', { name: 'Upload again' }).isVisible());
await convert();
await page.getByRole('button', { name: 'Start over' }).click();
console.log('after start over: rows', await page.locator('[data-files] li').count(), 'workspace hidden', await page.locator('[data-generic-workspace]').isHidden());

// 5. Trailing newline at the 50-page boundary.
for (const [label, content] of [
  ['2400 no newline', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n')],
  ['2400 + newline', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n') + '\n'],
  ['2399 + newline', Array.from({ length: 2399 }, (_, i) => `Line ${i + 1}`).join('\n') + '\n'],
]) {
  await goto();
  await choose('boundary.txt', content);
  const result = await convert();
  console.log(`boundary ${label}:`, JSON.stringify(result));
}

console.log('log:', log);
await browser.close();
