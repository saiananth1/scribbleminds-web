import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const BASE = 'http://127.0.0.1:4361';

// Build a multi-feature fixture: images pages + tables pages + acroform page.
const multi = await PDFDocument.create();
for (const name of ['images.pdf', 'tables.pdf', 'acroform.pdf']) {
  const src = await PDFDocument.load(fs.readFileSync(path.join(CORPUS, name)));
  for (const page of await multi.copyPages(src, src.getPageIndices())) multi.addPage(page);
}
fs.writeFileSync(path.join(OUT, 'multi-feature.pdf'), await multi.save());
// Zero-page PDF.
const zero = await PDFDocument.create();
fs.writeFileSync(path.join(OUT, 'zero-pages.pdf'), await zero.save());

async function readTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const texts = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const p = await pdf.getPage(i);
      const c = await p.getTextContent();
      texts.push(c.items.flatMap((it) => ('str' in it && it.str ? [it.str] : [])).join(''));
    }
    return texts;
  } finally { await task.destroy(); }
}
const multiSource = await readTexts(fs.readFileSync(path.join(OUT, 'multi-feature.pdf')));

const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } })).newPage();
const net = [];
page.on('pageerror', (e) => net.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') net.push(`console.error: ${m.text()}`); });
page.on('requestfailed', (r) => net.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

const choose = () => page.getByRole('button', { name: 'Choose PDF', exact: true });
async function open(file) {
  await page.goto(BASE + '/app/organize-pdf/');
  await choose().waitFor();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), choose().click()]);
  await chooser.setFiles(file);
}
async function waitRows(n) {
  await page.waitForFunction((c) => document.querySelectorAll('[data-list] > li').length === c, n, { timeout: 60000 });
}

// 1. Multi-feature PDF: load, reorder, save, reopen.
await open(path.join(OUT, 'multi-feature.pdf'));
await waitRows(5);
for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Move page 5 up' }).click();
await page.getByRole('button', { name: /Save page order/ }).click();
const link = page.getByRole('link', { name: /Download PDF/ }).first();
await link.waitFor({ timeout: 90000 });
const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
const savedPath = path.join(OUT, 'downloads-fresh', 'multi-feature.pdf');
await dl.saveAs(savedPath);
const savedTexts = await readTexts(fs.readFileSync(savedPath));
const expectedMulti = [multiSource[4], multiSource[0], multiSource[1], multiSource[2], multiSource[3]];
console.log('multi-feature reorder:', JSON.stringify(savedTexts) === JSON.stringify(expectedMulti) ? 'PASS' : `FAIL ${JSON.stringify(savedTexts)} vs ${JSON.stringify(expectedMulti)}`);

// 2. Continue links hrefs.
console.log('continue hrefs:', await page.locator('[data-result-continue] a').evaluateAll((els) => els.map((e) => e.getAttribute('href'))));

// 3. Drop zone: single PDF.
await page.goto(BASE + '/app/organize-pdf/');
await choose().waitFor();
const drop = page.locator('[data-drop]').first();
const b64 = fs.readFileSync(path.join(CORPUS, 'simple-3p.pdf')).toString('base64');
await page.evaluate(async ({ b64 }) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], 'simple-3p.pdf', { type: 'application/pdf' }));
  const ev = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
  document.querySelector('[data-drop]').dispatchEvent(ev);
}, { b64 });
await waitRows(3);
console.log('drop single: PASS 3 rows');

// 4. Drop two PDFs.
await page.goto(BASE + '/app/organize-pdf/');
await choose().waitFor();
await page.evaluate(async ({ b64 }) => {
  const make = (name) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: 'application/pdf' });
  };
  const dt = new DataTransfer();
  dt.items.add(make('a.pdf'));
  dt.items.add(make('b.pdf'));
  document.querySelector('[data-drop]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, { b64 });
await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent?.includes('Choose one PDF'), undefined, { timeout: 20000 });
console.log('drop two: PASS ->', (await page.locator('[data-error]').first().textContent()).trim());

// 5. Zero-page PDF.
await open(path.join(OUT, 'zero-pages.pdf'));
await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent?.trim(), undefined, { timeout: 20000 });
console.log('zero pages:', (await page.locator('[data-error]').first().textContent()).trim(), '| rows:', await page.locator('[data-list] > li').count());

// 6. FAQ preview claim - count real controls after opening preview.
await open(path.join(CORPUS, 'twelve-pages.pdf'));
await waitRows(12);
await page.getByRole('button', { name: 'Preview page 4' }).click();
const drawer = page.locator('[data-preview-drawer]').first();
await drawer.waitFor({ state: 'visible' });
console.log('preview drawer prev/next:', await page.getByRole('button', { name: /Previous page|Next page/ }).count(),
  '| number inputs:', await drawer.locator('input[type="number"], input[type="text"]').count(),
  '| drawer buttons:', await drawer.getByRole('button').allTextContents());

console.log('net:', net);
await browser.close();
