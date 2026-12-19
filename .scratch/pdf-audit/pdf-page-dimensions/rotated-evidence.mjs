import { chromium } from 'playwright';
import fs from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

// independent page sizes via pdfjs (rotation-aware viewport)
const data = new Uint8Array(fs.readFileSync(corpus + '/rotated.pdf'));
const doc = await getDocument({ data }).promise;
for (let i = 1; i <= doc.numPages; i++) {
  const p = await doc.getPage(i);
  const v = p.getViewport({ scale: 1 });
  const mb = p.view;
  console.log(`pdfjs p${i}: rotation=${p.rotate} view=${mb[2]-mb[0]}x${mb[3]-mb[1]} viewport=${v.width}x${v.height}`);
}
await doc.cleanup();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
await page.locator('[data-wb-file]').setInputFiles(corpus + '/rotated.pdf');
await page.waitForTimeout(3000);
console.log('\ntable:', JSON.stringify(await page.locator('main table').evaluateAll(ts => ts.map(t => [...t.rows].map(r => [...r.cells].map(c => c.textContent.trim()))))));
console.log('preview papers:', JSON.stringify(await page.locator('.preview-paper').evaluateAll(els => els.map(e => `${e.dataset.width}x${e.dataset.height}`))));
console.log('preview canvases:', JSON.stringify(await page.locator('.preview-paper canvas').evaluateAll(els => els.map(e => `${e.width}x${e.height}`))));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-page-dimensions/rotated-app-desktop.png', fullPage: true });
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
