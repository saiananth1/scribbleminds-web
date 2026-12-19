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
const rec = (k, v) => console.log(k, '=', JSON.stringify(v));

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'dropdown-display.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
const select = page.locator('[data-fields] select');
rec('select options', await select.locator('option').allTextContents());
rec('select current value', await select.inputValue());
await page.screenshot({ path: path.join(scratch, 'shots', 'dropdown-display-loaded.png'), fullPage: true });

// Save without touching the dropdown
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
const out = path.join(downloads, 'dropdown-display-filled.pdf');
await download.saveAs(out);
const pdf = await PDFDocument.load(fs.readFileSync(out));
const d = pdf.getForm().getDropdown('state');
rec('saved select options', d.getOptions());
rec('saved /V value', d.getSelected());

// Now explicitly select "New York" and save
await select.selectOption('New York');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
const dl2 = page.waitForEvent('download');
await page.click('[data-download]');
const download2 = await dl2;
const out2 = path.join(downloads, 'dropdown-display-picked.pdf');
await download2.saveAs(out2);
const pdf2 = await PDFDocument.load(fs.readFileSync(out2));
rec('saved picked /V value', pdf2.getForm().getDropdown('state').getSelected());

console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
