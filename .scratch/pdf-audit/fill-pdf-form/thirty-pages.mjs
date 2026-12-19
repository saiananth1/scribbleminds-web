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

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'thirty-pages-form.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 30000 });
await page.fill('[data-fields] input', 'note on page 30');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])', { timeout: 60000 });
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
const out = path.join(downloads, 'thirty-filled.pdf');
await download.saveAs(out);
const pdf = await PDFDocument.load(fs.readFileSync(out));
console.log('thirty pages kept:', pdf.getPageCount(), 'value:', JSON.stringify(pdf.getForm().getTextField('page_note').getText()), 'bytes:', fs.statSync(out).size);
console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
