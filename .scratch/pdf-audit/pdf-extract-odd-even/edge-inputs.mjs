import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

// zero-page PDF
function zeroPagePdf() {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [] /Count 0 >>'];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 250)}`); });
const outcome = async (label) => {
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 60000 });
  console.log(`${label}: meta=${JSON.stringify(await page.locator('[data-wb-meta]').innerText())} err=${JSON.stringify(await page.locator('[data-wb-error]').innerText())} links=${await page.locator('[data-wb-actions] a').count()}`);
};

// zero-page PDF through file input
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles({ name: 'zero-pages.pdf', mimeType: 'application/pdf', buffer: zeroPagePdf() });
await page.locator('[data-wb-run]').click();
await outcome('zero-page');

// CSV dropped on the drop zone
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
const csv = Buffer.from('a,b\n1,2\n');
await page.evaluate(async ({ b64, name }) => {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const file = new File([bin], name, { type: 'text/csv' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const target = document.querySelector('[data-wb-drop]');
  for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
}, { b64: csv.toString('base64'), name: 'data.csv' });
await page.waitForTimeout(800);
const runVisible = await page.locator('[data-wb-run]').isVisible();
console.log('csv drop: run visible=', runVisible);
if (runVisible) { await page.locator('[data-wb-run]').click(); await outcome('csv drop'); }

// uppercase .PDF extension
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
await page.locator('[data-wb-run]').click();
await outcome('normal');
console.log('logs=', JSON.stringify(logs));
await browser.close();
