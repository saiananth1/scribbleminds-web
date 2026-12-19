import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
const downloads = path.join(scratch, 'downloads');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

async function outcome(file) {
  await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-picker]', file);
  await page.waitForFunction(() => {
    const ws = document.querySelector('[data-workspace]');
    const err = document.querySelector('[data-pick-error]');
    return (ws && !ws.hidden) || (err && err.textContent.trim());
  }, null, { timeout: 20000 });
  const visible = await page.locator('[data-workspace]').isVisible();
  if (!visible) return { accepted: false, error: (await page.textContent('[data-pick-error]')).trim() };
  return { accepted: true, fields: await page.locator('[data-fields] .fill-control').count(), skipped: (await page.textContent('[data-skipped]')).trim() };
}

for (const name of ['xfa-form-real.pdf', 'thirty-pages-form.pdf', 'thirty-one-pages-form.pdf', 'fields-201.pdf', 'multipage-form.pdf']) {
  console.log(name, '->', JSON.stringify(await outcome(path.join(fixtures, name))));
}

// multipage: field on page 2, save, verify page count and value
await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'multipage-form.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.fill('[data-fields] input', 'page two note');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
const out = path.join(downloads, 'multipage-filled.pdf');
await download.saveAs(out);
const pdf = await PDFDocument.load(fs.readFileSync(out));
console.log('multipage saved pages:', pdf.getPageCount(), 'value:', JSON.stringify(pdf.getForm().getTextField('page_note').getText()));

console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
