import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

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
await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 15000 });
await page.waitForTimeout(1500);
const fields = await page.$$eval('[data-fields] .fill-control', (els) => els.map((el) => ({
  html: el.innerHTML.slice(0, 300),
  label: el.querySelector('label')?.textContent,
  type: el.querySelector('input,select,textarea')?.tagName,
  inputType: el.querySelector('input')?.type,
  options: [...el.querySelectorAll('option')].map((o) => o.value),
})));
console.log(JSON.stringify(fields, null, 2));
console.log('skipped:', await page.textContent('[data-skipped]'));
console.log('logs:', logs);
await page.screenshot({ path: path.join(scratch, 'shots', 'probe-acroform.png'), fullPage: true });
await browser.close();
