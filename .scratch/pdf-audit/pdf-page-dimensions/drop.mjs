import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

for (const name of ['mixed-sizes.pdf', 'unicode.txt']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
  const bytes = [...fs.readFileSync(corpus + '/' + name)];
  await page.evaluate(({ name, bytes }) => {
    const drop = document.querySelector('[data-wb-drop]');
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(bytes)], name, { type: name.endsWith('.pdf') ? 'application/pdf' : 'text/plain' }));
    for (const type of ['dragenter', 'dragover', 'drop']) {
      drop.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
  }, { name, bytes });
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({
    inputFiles: document.querySelector('[data-wb-file]')?.files?.length,
    tables: document.querySelectorAll('main table').length,
    alerts: [...document.querySelectorAll('[role="alert"], .wb-error, [data-wb-error]')].map(e => e.textContent.trim()).filter(Boolean),
  }));
  console.log(`DROP ${name}:`, JSON.stringify(state), 'logs:', logs.length ? logs.join(' | ') : '(none)');
  await page.close();
}
await browser.close();
