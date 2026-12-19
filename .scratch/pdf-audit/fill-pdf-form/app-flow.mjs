import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
const downloads = path.join(scratch, 'downloads');
const corpus = path.join(root, '.scratch/pdf-edge-corpus/files');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));

const rec = (k, v) => console.log(k, '=', JSON.stringify(v));

await page.goto(base + '/app/fill-pdf-form/', { waitUntil: 'networkidle' });
rec('initial workspace visible', await page.locator('[data-workspace]').isVisible());
rec('app reset button count', await page.locator('[data-app-reset]').count());
rec('body classes', await page.getAttribute('body', 'class'));
await page.screenshot({ path: path.join(scratch, 'shots', 'app-initial.png'), fullPage: true });

await page.setInputFiles('[data-picker]', path.join(fixtures, 'multi-field.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
rec('fields after upload', await page.locator('[data-fields] .fill-control').count());

// fill one field, save, download
await page.locator('[data-fields] input').first().fill('App route value');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
const out = path.join(downloads, 'app-route-filled.pdf');
await download.saveAs(out);
const saved = await PDFDocument.load(fs.readFileSync(out));
rec('app route saved value', saved.getForm().getTextField('applicant_name').getText());
rec('app route saved pages', saved.getPageCount());

// replace with another valid form via Upload again
const chooserPromise = page.waitForEvent('filechooser');
await page.click('[data-replace]');
const chooser = await chooserPromise;
await chooser.setFiles(path.join(fixtures, 'unicode-long.pdf'));
await page.waitForFunction(() => document.querySelector('[data-fields] .fill-control')?.textContent.includes('Full name'), null, { timeout: 20000 });
rec('fields after replace', await page.locator('[data-fields] .fill-control').count());
rec('replace error text', (await page.textContent('[data-error]')).trim());
rec('result hidden after replace', await page.locator('[data-result]').isHidden());

// replace with invalid file: old form should remain usable?
const chooserPromise2 = page.waitForEvent('filechooser');
await page.click('[data-replace]');
const chooser2 = await chooserPromise2;
await chooser2.setFiles(path.join(corpus, 'protected.pdf'));
await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent.trim(), null, { timeout: 20000 });
rec('replace invalid error', (await page.textContent('[data-error]')).trim());
rec('fields after invalid replace', await page.locator('[data-fields] .fill-control').count());
rec('workspace visible after invalid replace', await page.locator('[data-workspace]').isVisible());
rec('save enabled after invalid replace', await page.locator('[data-save]').isEnabled());

// app reset
if (await page.locator('[data-app-reset]').count()) {
  await page.click('[data-app-reset]');
  rec('workspace visible after app reset', await page.locator('[data-workspace]').isVisible());
  rec('fields after app reset', await page.locator('[data-fields] .fill-control').count());
  rec('body classes after app reset', await page.getAttribute('body', 'class'));
}

// start over from result in app route
await page.setInputFiles('[data-picker]', path.join(fixtures, 'readonly.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.locator('[data-fields] input').first().fill('abc');
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
await page.click('[data-start-over]');
rec('workspace visible after start over in app', await page.locator('[data-workspace]').isVisible());
rec('result hidden after start over', await page.locator('[data-result]').isHidden());
rec('body classes after start over', await page.getAttribute('body', 'class'));

console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
