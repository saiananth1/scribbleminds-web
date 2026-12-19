import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const b64 = fs.readFileSync(path.join(corpus, 'mixed-sizes.pdf')).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await page.evaluate((b64) => {
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const file = new File([bytes], 'dropped-mixed.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const drop = document.querySelector('[data-wb-drop]');
  drop.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
  drop.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
}, b64);
await page.waitForTimeout(1500);
const inputVal = await page.locator('#wb-pdf-inspector-file').evaluate(el => el.value);
const status = await page.locator('[data-wb-file-label]').innerText();
const out = await page.locator('[data-wb-output]').innerText();
console.log('drop input:', JSON.stringify(inputVal), '| status:', JSON.stringify(status), '| output:', out.split('\n').slice(0, 3).join(' / '), '| errors:', JSON.stringify(errors));
await browser.close();
