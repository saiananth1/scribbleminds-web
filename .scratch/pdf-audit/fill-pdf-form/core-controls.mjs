import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
const corpus = path.join(root, '.scratch/pdf-edge-corpus/files');
const downloads = path.join(scratch, 'downloads');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));
const rec = (k, v) => console.log(k, '=', JSON.stringify(v));

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });

// choose button opens the file chooser
const chooserPromise = page.waitForEvent('filechooser');
await page.click('[data-choose]');
const chooser = await chooserPromise;
await chooser.setFiles(path.join(corpus, 'acroform.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');

// wait for preview render to settle
await page.waitForSelector('.preview-pages canvas', { timeout: 20000 });
rec('preview page figures', await page.locator('.preview-pages .preview-page').count());
rec('preview meta', (await page.textContent('[data-preview-meta]')).trim());

// special characters roundtrip
const special = `O'Brien & <Sons> "quoted" € – ½`;
await page.locator('[data-fields] input:not([type=checkbox])').first().fill(special);
// clear the dropdown back to placeholder
await page.locator('[data-fields] select').selectOption('');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
const out = path.join(downloads, 'special-chars-filled.pdf');
await download.saveAs(out);
const pdf = await PDFDocument.load(fs.readFileSync(out));
const form = pdf.getForm();
rec('special text roundtrip', form.getTextField('person.name').getText());
rec('dropdown cleared value', form.getDropdown('person.country').getSelected());
rec('pages kept', pdf.getPageCount());

// clearing text after it had a value
await page.locator('[data-fields] input:not([type=checkbox])').first().fill('');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
const dl2 = page.waitForEvent('download');
await page.click('[data-download]');
const download2 = await dl2;
const out2 = path.join(downloads, 'cleared-text-filled.pdf');
await download2.saveAs(out2);
const pdf2 = await PDFDocument.load(fs.readFileSync(out2));
rec('cleared text value', pdf2.getForm().getTextField('person.name').getText() ?? null);

// drag & drop of a valid form
await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
const bytes = [...fs.readFileSync(path.join(fixtures, 'unicode-long.pdf'))];
await page.evaluate((bytes) => {
  const file = new File([new Uint8Array(bytes)], 'dropped-form.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const drop = document.querySelector('[data-drop]');
  drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, bytes);
await page.waitForSelector('[data-workspace]:not([hidden])');
rec('dropped file fields', await page.locator('[data-fields] .fill-control').count());
rec('dropped file picker error', (await page.textContent('[data-pick-error]')).trim());

// wait a moment so the preview requests settle
await page.waitForTimeout(3000);
rec('@vite env request failed?', logs.filter((l) => l.includes('requestfailed')));
console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
