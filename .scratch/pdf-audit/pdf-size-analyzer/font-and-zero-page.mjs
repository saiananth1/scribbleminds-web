import { chromium } from 'playwright';
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import { readFileSync } from 'node:fs';

// Prove the fixture really has a font resource even though /BaseFont is not in raw bytes.
const doc = await PDFDocument.load(readFileSync('.scratch/pdf-audit/pdf-size-analyzer/font-objstm.pdf'));
const page = doc.getPage(0);
const resources = page.node.Resources();
const fonts = resources?.lookup(PDFName.of('Font'));
const fontNames = fonts instanceof PDFDict ? fonts.keys().map((k) => {
  const fd = fonts.lookup(k);
  return fd instanceof PDFDict ? fd.lookup(PDFName.of('BaseFont'))?.toString() : '?';
}) : [];
console.log('pdf-lib sees font resources:', fontNames);

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page2 = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const events = [];
page2.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page2.on('pageerror', (e) => events.push('pageerror: ' + e.message));

for (const file of ['font-objstm.pdf', 'zero-page.pdf']) {
  await page2.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  await page2.locator('input[type=file][data-wb-file]').setInputFiles(`.scratch/pdf-audit/pdf-size-analyzer/${file}`);
  await page2.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table') || document.querySelector('[data-wb-error]:not([hidden])'), null, { timeout: 20000 }).catch(() => {});
  await page2.waitForTimeout(400);
  const res = await page2.evaluate(() => ({
    meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() || '',
    rows: [...document.querySelectorAll('[data-wb-output] .wb-table tr')].map((tr) => [...tr.querySelectorAll('th,td')].map((c) => c.textContent?.trim())),
    error: document.querySelector('[data-wb-error]:not([hidden])')?.textContent?.trim() || '',
    status: document.querySelector('[data-wb-status]')?.textContent?.trim() || '',
  }));
  console.log(`\n== ${file}`);
  console.log('meta:', res.meta);
  console.log('error:', res.error, '| status:', res.status);
  console.log('rows:', JSON.stringify(res.rows));
}
console.log('\nevents:', events.length ? events : 'none');
await browser.close();
