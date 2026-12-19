import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const BASE = 'http://127.0.0.1:4361';

// Merge images.pdf + tables.pdf into one multi-feature PDF
const merged = await PDFDocument.create();
for (const name of ['images.pdf', 'tables.pdf']) {
  const src = await PDFDocument.load(fs.readFileSync(path.join(CORPUS, name)));
  const pages = await merged.copyPages(src, src.getPageIndices());
  for (const p of pages) merged.addPage(p);
}
const mergedPath = path.join(OUT, 'fixtures', 'images-and-tables.pdf');
fs.writeFileSync(mergedPath, await merged.save());

// Unicode-named copy
const unicodePath = path.join(OUT, 'fixtures', 'résumé report.pdf');
fs.copyFileSync(path.join(CORPUS, 'one-page.pdf'), unicodePath);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

async function run(file, pages) {
  const page = await context.newPage();
  await page.goto(`${BASE}/app/pdf-to-jpg/`);
  await page.locator('input[data-file]').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
  if (pages !== undefined) await page.getByLabel('Pages to export').fill(pages);
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => {
    const busy = document.querySelector('form')?.getAttribute('aria-busy') === 'true';
    return !busy && (document.querySelector('[data-results]')?.hidden === false || document.querySelector('[data-error-summary][data-visible]'));
  }, null, { timeout: 300000 });
  const error = (await page.locator('[data-error]').textContent() || '').trim();
  const names = await page.locator('[data-result-list] a[download]').evaluateAll((els) => els.map((e) => e.getAttribute('download')));
  const zipVisible = await page.locator('.result-zip').isVisible();
  let zipInfo = null;
  if (zipVisible) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.result-zip button').click()]);
    const target = path.join(OUT, 'downloads', 'extras-' + path.basename(file), dl.suggestedFilename());
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await dl.saveAs(target);
    const buf = fs.readFileSync(target);
    let entries = 0; let i = 0;
    while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
      const size = buf.readUInt32LE(i + 18); const nl = buf.readUInt16LE(i + 26); const el = buf.readUInt16LE(i + 28);
      i += 30 + nl + el + size; entries++;
    }
    zipInfo = { filename: dl.suggestedFilename(), entries, declared: buf.readUInt16LE(buf.length - 12) };
  }
  await page.close();
  return { error, count: names.length, names: names.slice(0, 4), zipVisible, zipInfo };
}

console.log('images-and-tables (4 pages):', JSON.stringify(await run(mergedPath, '')));
console.log('unicode filename:', JSON.stringify(await run(unicodePath, '')));
console.log('whitespace pages:', JSON.stringify(await run(path.join(CORPUS, 'simple-3p.pdf'), '   ')));
console.log('thirty all:', JSON.stringify(await run(path.join(OUT, 'fixtures', 'thirty.pdf'), '')));
await browser.close();
