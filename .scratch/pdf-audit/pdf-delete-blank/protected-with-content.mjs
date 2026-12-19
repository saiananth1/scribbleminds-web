import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-delete-blank';

async function pdfText(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, verbosity: 0, disableWorkerRendering: true });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });

// 1. Protect twelve-pages.pdf through the site's own protect tool.
await page.goto(`${BASE}/pdf-tools/protect-pdf/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', `${CORPUS}/twelve-pages.pdf`);
await page.waitForSelector('#field-password', { timeout: 15000 });
await page.fill('#field-password', 'audit-secret-1');
await page.fill('#field-confirm-password', 'audit-secret-1');
await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
await page.waitForSelector('a[download]', { timeout: 60000 });
const dlPromise = page.waitForEvent('download', { timeout: 60000 });
await page.locator('a[download]').first().click();
const dl = await dlPromise;
const protectedPath = `${OUT}/twelve-pages-protected.pdf`;
await dl.saveAs(protectedPath);
const protectedBytes = await readFile(protectedPath);
console.log('protected copy saved, bytes', protectedBytes.length, 'name', dl.suggestedFilename());
console.log('reopened with password pages:', (await pdfText(protectedBytes, 'audit-secret-1')).length);

// 2. Feed it to pdf-delete-blank in ranges mode.
await page.goto(`${BASE}/pdf-tools/pdf-delete-blank/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file][data-wb-file]', protectedPath);
await page.waitForSelector('form[data-wb-stage="workspace"]');
await page.selectOption('select[name="mode"]', 'ranges');
await page.fill('input[name="pages"]', '2');
await page.click('button[data-wb-run]');
await page.waitForSelector('[data-wb-actions] a[download], [data-wb-error]:not([hidden])', { timeout: 60000 });
const meta = await page.locator('[data-wb-meta]').textContent();
const err = await page.locator('[data-wb-error]').textContent();
console.log('delete-blank meta:', JSON.stringify(meta), 'error:', JSON.stringify(err));
const link = page.locator('[data-wb-actions] a[download]');
if (await link.count()) {
  const b64 = await page.evaluate(async () => {
    const a = document.querySelector('[data-wb-actions] a[download]');
    const buf = new Uint8Array(await (await fetch(a.href)).blob().arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const produced = Buffer.from(b64, 'base64');
  await writeFile(`${OUT}/twelve-protected-ranges-out.pdf`, produced);
  const pages = await pdfText(produced).catch((e) => `ERROR ${e.name}: ${e.message}`);
  console.log('produced pages (no password):', JSON.stringify(pages).slice(0, 400));
  const pagesPw = await pdfText(produced, 'audit-secret-1').catch((e) => `ERROR ${e.name}: ${e.message}`);
  console.log('produced pages (with password):', JSON.stringify(pagesPw).slice(0, 400));
}

// 3. Blank mode on the same protected file for comparison.
await page.setInputFiles('input[type=file][data-wb-file]', protectedPath);
await page.selectOption('select[name="mode"]', 'blank');
await page.click('button[data-wb-run]');
await page.waitForSelector('[data-wb-error]:not([hidden])', { timeout: 60000 });
console.log('blank mode error:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));

await b.close();
