// Run the multi-feature fixture through the tool and verify reverse order; also capture the -reversed copy mismatch evidence.
import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-reverse';
const fixture = path.join(OUT, 'fixtures/multi-feature.pdf');

async function pdfInfo(filePath) {
  const data = new Uint8Array(await readFile(filePath));
  const task = getDocument({ data, verbosity: 0, useSystemFonts: false, disableFontFace: true });
  const doc = await task.promise;
  const numPages = doc.numPages;
  const pages = [];
  for (let i = 1; i <= numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim();
    const vp = page.getViewport({ scale: 1 });
    pages.push({ text, width: Math.round(vp.width), height: Math.round(vp.height), rotate: page.rotate });
  }
  await task.destroy();
  return { pageCount: numPages, pages };
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => errs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-reverse/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles(fixture);
await page.waitForTimeout(2000);
await page.locator('[data-wb-run]').first().click();
await page.waitForSelector('[data-wb-actions] a[download]', { timeout: 120000 });
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download]').first().click()]);
const dest = path.join(OUT, 'downloads', `multi-feature__${download.suggestedFilename()}`);
await download.saveAs(dest);
const orig = await pdfInfo(fixture);
const out = await pdfInfo(dest);
const issues = [];
if (orig.pageCount !== out.pageCount) issues.push(`count ${orig.pageCount}->${out.pageCount}`);
for (let i = 0; i < Math.min(orig.pageCount, out.pageCount); i++) {
  const o = orig.pages[orig.pageCount - 1 - i], r = out.pages[i];
  if (o.text !== r.text) issues.push(`p${i + 1} text ${JSON.stringify(o.text)} != ${JSON.stringify(r.text)}`);
  if (o.width !== r.width || o.height !== r.height) issues.push(`p${i + 1} size ${o.width}x${o.height} != ${r.width}x${r.height}`);
  if (o.rotate !== r.rotate) issues.push(`p${i + 1} rot ${o.rotate} != ${r.rotate}`);
}
console.log(JSON.stringify({ filename: download.suggestedFilename(), in: orig.pageCount, out: out.pageCount, issues, orig: orig.pages, reversed: out.pages, errs }, null, 1));

// copy-mismatch evidence on the landing page
await page.goto(`${BASE}/pdf-tools/pdf-reverse/`, { waitUntil: 'networkidle' });
const copy = await page.evaluate(() => {
  const body = document.body.innerText;
  const hits = [...body.matchAll(/.{0,70}-reversed\.pdf.{0,70}/g)].map((m) => m[0].replace(/\s+/g, ' '));
  return { hits };
});
console.log('COPY', JSON.stringify(copy));
const faq = page.getByText('-reversed.pdf').first();
if (await faq.count()) {
  await faq.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, 'shots', 'copy-reversed-filename.png') });
}
await browser.close();
