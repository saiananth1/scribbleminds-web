import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'ragged.csv', mimeType: 'text/csv', buffer: await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/ragged.csv') });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button')].map((b) => {
  const s = getComputedStyle(b); const r = b.getBoundingClientRect();
  return { text: b.innerText.trim(), cls: b.className, w: r.width, h: r.height, display: s.display, visibility: s.visibility, opacity: s.opacity, position: s.position, offsetParent: !!b.offsetParent };
})), null, 1));
await browser.close();
