import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const downloads = `${scratch}/downloads`;
await mkdir(downloads, { recursive: true });

const files = [
  ['quoted-multiline.csv', `${corpus}/quoted-multiline.csv`],
  ['semicolon.csv', `${corpus}/semicolon.csv`],
  ['bom.csv', `${corpus}/bom.csv`],
  ['wide-200.csv', `${corpus}/wide-200.csv`],
  ['unicode.csv', `${corpus}/unicode.csv`],
  ['ragged.csv', `${corpus}/ragged.csv`],
  ['empty.csv', `${corpus}/empty.csv`],
  ['unicode.txt', `${corpus}/unicode.txt`],
  ['complex.md', `${corpus}/complex.md`],
  ['excel-crlf.csv', `${scratch}/fixtures/excel-crlf.csv`],
  ['tenk.csv', `${scratch}/fixtures/tenk.csv`],
  ['long-cell.csv', `${scratch}/fixtures/long-cell.csv`],
  ['weird-delim.csv', `${scratch}/fixtures/weird-delim.csv`],
  ['invalid-utf8.csv', `${scratch}/fixtures/invalid-utf8.csv`],
  ['header-only.csv', `${scratch}/fixtures/header-only.csv`],
];

async function pdfjsRead(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
    pages.push(text);
  }
  const numPages = doc.numPages;
  await task.destroy();
  return { numPages, pages };
}

const browser = await chromium.launch({ channel: 'chrome' });
const report = [];

for (const [name, path] of files) {
  const buffer = await readFile(path);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  const entry = { name, errors, result: null, errorText: null, pdf: null };
  try {
    await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle', timeout: 30000 });
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
    await (await picker).setFiles({ name, mimeType: name.endsWith('.md') ? 'text/markdown' : name.endsWith('.txt') ? 'text/plain' : 'text/csv', buffer });
    const convert = page.getByRole('button', { name: 'Convert CSV to PDF', exact: true });
    await convert.waitFor({ state: 'visible', timeout: 15000 });
    await convert.click();
    await page.waitForFunction(() => {
      const text = document.querySelector('main')?.innerText ?? '';
      return /PDF ready|unsupported character|nonempty, valid UTF-8|exceed|something went wrong|failed|invalid/i.test(text) && !/Converting/.test(text);
    }, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(300);
    const mainText = await page.evaluate(() => document.querySelector('main')?.innerText ?? '');
    const link = page.locator('a[download$=".pdf"]').first();
    if (await link.count()) {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), link.click()]);
      const saved = `${downloads}/${name}.pdf`;
      await download.saveAs(saved);
      const bytes = await readFile(saved);
      const doc = await PDFDocument.load(bytes);
      const pdfjs = await pdfjsRead(bytes);
      entry.result = 'download';
      entry.pdf = {
        suggested: download.suggestedFilename(),
        bytes: bytes.length,
        pages: doc.getPageCount(),
        pdfjsPages: pdfjs.numPages,
        textHead: pdfjs.pages[0]?.slice(0, 400),
        textTail: pdfjs.pages.at(-1)?.slice(-300),
        fullTextLength: pdfjs.pages.join(' ').length,
      };
      await writeFile(`${downloads}/${name}.text.txt`, pdfjs.pages.join('\n\n---- page ----\n\n'));
    } else {
      entry.result = 'no-download';
      const m = mainText.match(/(Choose a nonempty[^\n]*|The document contains[^\n]*|A cell contains[^\n]*|This document would exceed[^\n]*|[^\n]*(?:went wrong|failed|invalid)[^\n]*)/i);
      entry.errorText = m ? m[1].trim() : mainText.slice(0, 500);
    }
    entry.mainText = mainText.slice(0, 1200);
  } catch (e) {
    entry.result = 'exception';
    entry.errorText = String(e).slice(0, 500);
  }
  await context.close();
  report.push(entry);
  console.log(`${name}: ${entry.result}${entry.errorText ? ' :: ' + entry.errorText : ''}${entry.pdf ? ` :: pages=${entry.pdf.pages} bytes=${entry.pdf.bytes}` : ''}${entry.errors.length ? ' :: ERRORS ' + entry.errors.join(' | ') : ''}`);
}

await writeFile(`${scratch}/corpus-report.json`, JSON.stringify(report, null, 2));
await browser.close();
