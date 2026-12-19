// Drag-and-drop a PDF onto the app drop zone.
import { chromium } from 'playwright';
import fs from 'node:fs';

const bytes = fs.readFileSync('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf').toString('base64');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const issues = [];
page.on('console', (m) => { if (m.type() === 'error') issues.push('console.error: ' + m.text()); });
page.on('pageerror', (e) => issues.push('pageerror: ' + String(e)));
await page.goto('http://127.0.0.1:4361/app/pdf-fonts/', { waitUntil: 'domcontentloaded' });
const drop = page.locator('[data-wb-drop]').first();
await drop.waitFor({ state: 'attached' });
await page.evaluate(({ b64 }) => {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  const file = new File([arr], 'dropped-simple.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const target = document.querySelector('[data-wb-drop]');
  for (const type of ['dragenter', 'dragover', 'drop']) {
    target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }
}, { b64: bytes });
await page.waitForTimeout(3000);
const out = await page.evaluate(() => ({
  fileLabel: document.querySelector('[data-wb-file-label]')?.textContent?.trim() ?? '',
  rows: [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) => [...tr.querySelectorAll('th,td')].map((c) => c.textContent.trim())),
  meta: (() => { const e = document.querySelector('[data-wb-meta]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
  err: (() => { const e = document.querySelector('[data-wb-error]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
}));
console.log(JSON.stringify(out, null, 2));
console.log('issues:', JSON.stringify(issues));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts/drop-result.png' });
await ctx.close();
await browser.close();
