import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const events = [];
page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page.on('pageerror', (e) => events.push('pageerror: ' + e.message));

await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
const b64 = (name) => readFileSync(join(CORPUS, name)).toString('base64');
const files = [
  ['first.pdf', b64('simple-3p.pdf')],
  ['second.pdf', b64('images.pdf')],
];
await page.evaluate(async (items) => {
  const dt = new DataTransfer();
  for (const [name, b64] of items) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
    dt.items.add(new File([arr], name, { type: 'application/pdf' }));
  }
  const target = document.querySelector('[data-wb-drop]');
  for (const type of ['dragenter', 'dragover', 'drop']) {
    target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }
}, files);
await page.waitForTimeout(2500);
const res = await page.evaluate(() => ({
  fileLabel: document.querySelector('[data-wb-file-label]')?.textContent?.trim(),
  tabs: [...document.querySelectorAll('.wb-file-tab')].map((t) => t.textContent),
  meta: document.querySelector('[data-wb-meta]')?.textContent?.trim(),
  pages: [...document.querySelectorAll('[data-wb-output] .wb-table tr')].map((tr) => tr.innerText.replaceAll('\t', ' | ')).join(' ;; '),
  previewMeta: document.querySelector('[data-generic-meta]')?.textContent?.trim(),
}));
console.log(JSON.stringify(res, null, 2));
console.log('events:', events.length ? events : 'none');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-size-analyzer/shots/multi-drop-desktop.png' });
await browser.close();
