import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'wide-200.csv', mimeType: 'text/csv', buffer: await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/wide-200.csv') });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
console.log(JSON.stringify(await page.evaluate(() => {
  const table = document.querySelector('.csv-preview');
  const parent = table?.parentElement;
  const s = parent ? getComputedStyle(parent) : null;
  return { tableWidth: table?.getBoundingClientRect().width, parent: parent?.className, overflowX: s?.overflowX, clientWidth: parent?.clientWidth, scrollWidth: parent?.scrollWidth, canScroll: parent ? parent.scrollWidth > parent.clientWidth : null };
}), null, 1));
// try scrolling the preview to the far right
await page.evaluate(() => { const p = document.querySelector('.csv-preview')?.parentElement; if (p) p.scrollLeft = p.scrollWidth; });
console.log('scrollLeft after scroll:', await page.evaluate(() => document.querySelector('.csv-preview')?.parentElement?.scrollLeft));
await browser.close();
