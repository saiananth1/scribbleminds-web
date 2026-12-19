import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const fixtures = {
  'accents.csv': 'name,city\nZoë,München\nJosé,São Paulo\n',
  'cyrillic.csv': 'name,city\nИван,Москва\nОльга,Киев\n',
  'arabic.csv': 'name,city\nأحمد,القاهرة\nليلى,دبي\n',
  'currency.csv': 'currency,amount\n₹,100\n₾,50\n៛,4000\n฿,25\n',
  'emoji.csv': 'name\n😀\n',
  'thai.csv': 'name\nสวัสดี\n',
  'unbroken.csv': 'id,data\n1,' + 'A'.repeat(20000) + '\n',
};
for (const [name, content] of Object.entries(fixtures)) await writeFile(`${scratch}/fixtures/${name}`, content);

async function pdfText(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
  }
  const pages = doc.numPages;
  await task.destroy();
  return { pages, text };
}

const browser = await chromium.launch({ channel: 'chrome' });
const report = [];
for (const name of Object.keys(fixtures)) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  const entry = { name, errors, result: null };
  try {
    await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
    await (await picker).setFiles({ name, mimeType: 'text/csv', buffer: await readFile(`${scratch}/fixtures/${name}`) });
    const convert = page.getByRole('button', { name: 'Convert CSV to PDF', exact: true });
    await convert.waitFor({ state: 'visible', timeout: 15000 });
    await convert.click();
    await page.waitForFunction(() => {
      const t = document.querySelector('main')?.innerText ?? '';
      return /PDF ready|unsupported character|nonempty, valid UTF-8|exceed|went wrong|failed/i.test(t);
    }, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(200);
    const link = page.locator('a[download$=".pdf"]').first();
    if (await link.count()) {
      const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const path = `${scratch}/downloads/unicode-${name}.pdf`;
      await dl.saveAs(path);
      const bytes = await readFile(path);
      const doc = await PDFDocument.load(bytes);
      const { pages, text } = await pdfText(bytes);
      entry.result = 'download';
      entry.pdfPages = doc.getPageCount();
      entry.pdfjsPages = pages;
      entry.text = text.slice(0, 500);
    } else {
      entry.result = 'no-download';
      const main = await page.evaluate(() => document.querySelector('main')?.innerText ?? '');
      entry.error = (main.match(/(Choose a nonempty[^\n]*|The document contains[^\n]*|A cell contains[^\n]*|This document would exceed[^\n]*)/) || [main.slice(0, 300)])[0];
    }
  } catch (e) {
    entry.result = 'exception';
    entry.error = String(e).slice(0, 300);
  }
  await context.close();
  report.push(entry);
  console.log(`${name}: ${entry.result}${entry.error ? ' :: ' + entry.error : ''}${entry.text ? ' :: ' + JSON.stringify(entry.text.slice(0, 200)) : ''}${errors.length ? ' :: ERR ' + errors.join(' | ') : ''}`);
}
await writeFile(`${scratch}/unicode-report.json`, JSON.stringify(report, null, 2));
await browser.close();
