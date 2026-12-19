import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const OUT = path.join(ROOT, '.scratch/pdf-audit/rtf-to-pdf');
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/app/rtf-to-pdf/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  page.getByRole('button', { name: 'Choose RTF', exact: true }).click(),
]);
await chooser.setFiles({ name: 'memo.rtf', mimeType: 'text/rtf', buffer: fs.readFileSync(path.join(ROOT, 'tests/fixtures/office/memo.rtf')) });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.locator('[data-generic-workspace] [data-run]').click();
const link = page.locator('[data-result-list] a[download]').first();
await link.waitFor({ state: 'visible', timeout: 600_000 });
const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
const saved = path.join(OUT, 'memo-download-app.pdf');
await download.saveAs(saved);
const bytes = fs.readFileSync(saved);
const doc = await PDFDocument.load(bytes);
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const pdf = await task.promise;
let text = '';
for (let i = 1; i <= pdf.numPages; i += 1) {
  const content = await (await pdf.getPage(i)).getTextContent();
  text += content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
}
await task.destroy().catch(() => {});
console.log(JSON.stringify({
  suggested: download.suggestedFilename(),
  magic: bytes.subarray(0, 5).toString(),
  pages: doc.getPageCount(),
  pdfjsPages: pdf.numPages,
  hasHeading: text.includes('Scribbleminds RTF Memo'),
  hasTable: text.includes('Reyes') && text.includes('40'),
  pageErrors: errors,
}, null, 2));
await page.screenshot({ path: path.join(OUT, 'desktop-app-result.png'), fullPage: true });
await browser.close();
