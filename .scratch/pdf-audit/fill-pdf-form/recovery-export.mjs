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
const rec = (k, v) => console.log(k, '=', JSON.stringify(v));

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });

// invalid then valid: error clearing
await page.setInputFiles('[data-picker]', path.join(corpus, 'protected.pdf'));
await page.waitForFunction(() => document.querySelector('[data-pick-error]')?.textContent.trim());
rec('protected error', (await page.textContent('[data-pick-error]')).trim());
await page.setInputFiles('[data-picker]', path.join(corpus, 'acroform.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
rec('pick error after valid upload', (await page.textContent('[data-pick-error]')).trim());

// CJK failure then recovery
const nameInput = page.locator('[data-fields] input:not([type=checkbox])').first();
await nameInput.fill('日本語');
await page.click('[data-save]');
await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent.trim(), null, { timeout: 15000 });
rec('CJK save error', (await page.textContent('[data-error]')).trim());
rec('fields enabled after failure', await page.locator('[data-fields]').isEnabled());
await nameInput.fill('Recovered Name');
rec('error cleared on input', (await page.textContent('[data-error]')).trim());
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])', { timeout: 15000 });
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
const out = path.join(downloads, 'recovered-filled.pdf');
await download.saveAs(out);
const pdf = await PDFDocument.load(fs.readFileSync(out));
rec('recovered value', pdf.getForm().getTextField('person.name').getText());

// Export As PNG from the result row
await page.click('.compress-export button');
const exportDl = page.waitForEvent('download');
await page.click('[data-compress-export-menu] [role=menuitem] >> nth=1');
const exported = await exportDl;
rec('export png filename', exported.suggestedFilename());
const pngPath = path.join(downloads, 'exported.png');
await exported.saveAs(pngPath);
rec('export png bytes', fs.statSync(pngPath).size);
rec('export status', (await page.textContent('[data-status]')).trim());

console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
