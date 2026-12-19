import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const corpus = path.join(root, '.scratch/pdf-edge-corpus/files');
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
fs.mkdirSync(path.join(scratch, 'shots'), { recursive: true });
fs.mkdirSync(path.join(scratch, 'downloads'), { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(corpus, 'acroform.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');

const text = page.locator('[data-fields] input:not([type=checkbox])').first();
const check = page.locator('[data-fields] input[type=checkbox]').first();
const select = page.locator('[data-fields] select').first();
await text.fill('Jane Doe');
await check.check();
await select.selectOption('US');

await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])', { timeout: 15000 });
console.log('summary:', await page.textContent('[data-summary]'));
console.log('status:', JSON.stringify(await page.textContent('[data-status]')));
console.log('error:', JSON.stringify(await page.textContent('[data-error]')));

const downloadPromise = page.waitForEvent('download');
await page.click('[data-download]');
const download = await downloadPromise;
const out = path.join(scratch, 'downloads', 'acroform-filled.pdf');
await download.saveAs(out);
console.log('downloaded:', download.suggestedFilename(), fs.statSync(out).size);

const pdf = await PDFDocument.load(fs.readFileSync(out));
const form = pdf.getForm();
console.log('pages:', pdf.getPageCount());
console.log('name:', JSON.stringify(form.getTextField('person.name').getText()));
console.log('agree:', form.getCheckBox('person.agree').isChecked());
console.log('country:', JSON.stringify(form.getDropdown('person.country').getSelected()));

// input after save hides result
await text.fill('Jane Doe 2');
console.log('result hidden after edit:', await page.locator('[data-result]').isHidden());

await page.screenshot({ path: path.join(scratch, 'shots', 'acroform-after-save.png'), fullPage: true });
console.log('logs:', logs);
await browser.close();
