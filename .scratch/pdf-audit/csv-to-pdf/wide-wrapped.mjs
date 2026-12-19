import { chromium } from 'playwright';
import { writeFile, readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });

// 13 columns, 3 rows, each cell unique token, first column long enough to wrap
const header = Array.from({ length: 13 }, (_, c) => `H${c}`);
const row1 = Array.from({ length: 13 }, (_, c) => c === 0 ? 'A0'.repeat(40) : `R1C${c}`);
const row2 = Array.from({ length: 13 }, (_, c) => `R2C${c}`);
const row3 = Array.from({ length: 13 }, (_, c) => c === 12 ? 'LAST-COL-VALUE' : `R3C${c}`);
const csv = [header, row1, row2, row3].map((r) => r.join(',')).join('\n');
await writeFile(`${scratch}/fixtures/thirteen-cols.csv`, csv);
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'thirteen-cols.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
const link = page.locator('a[download$=".pdf"]').first();
await link.waitFor({ state: 'visible', timeout: 60000 });
const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
const path = `${scratch}/downloads/thirteen-cols.pdf`;
await dl.saveAs(path);
const bytes = await readFile(path);
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const doc = await task.promise;
let text = '';
const pageTexts = [];
for (let i = 1; i <= doc.numPages; i++) {
  const p = await doc.getPage(i);
  const content = await p.getTextContent();
  const t = content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
  pageTexts.push(t);
  text += '\n' + t;
}
console.log('pages:', doc.numPages);
const expected = [...header, ...row2, ...row3, ...row1.filter((v, i) => i !== 0)];
const missing = expected.filter((token) => !text.includes(token));
console.log('missing tokens:', JSON.stringify(missing));
console.log('H0 appears:', (text.match(/H0/g) || []).length, 'H12 appears:', (text.match(/H12/g) || []).length);
console.log('LAST-COL-VALUE present:', text.includes('LAST-COL-VALUE'));
console.log('page 1 head:', JSON.stringify(pageTexts[0].slice(0, 160)));
console.log('page 2 head:', JSON.stringify(pageTexts[1]?.slice(0, 160)));
await task.destroy();
await context.close();
await browser.close();
