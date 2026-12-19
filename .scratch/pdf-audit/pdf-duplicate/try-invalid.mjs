import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });

async function tryFile(file, route = '/pdf-tools/pdf-duplicate/') {
  const page = await context.newPage();
  const logs = [];
  page.on('console', m => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', e => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${BASE}${route}`);
  await page.locator('input[type=file]').setInputFiles(file);
  await page.waitForTimeout(200);
  await page.locator('[data-wb-run]').click();
  const outcome = await Promise.race([
    page.waitForSelector('[data-wb-error]:not([hidden])', { timeout: 30000 }).then(() => 'error'),
    page.waitForSelector('[data-wb-meta]:not([hidden])', { timeout: 30000 }).then(() => 'success'),
  ]).catch(() => 'timeout');
  const err = await page.locator('[data-wb-error]').textContent();
  const meta = await page.locator('[data-wb-meta]').textContent();
  let downloadInfo = '';
  if (outcome === 'success') {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-wb-actions] a').first().click(),
    ]);
    const path = `.scratch/pdf-audit/pdf-duplicate/downloads/try-${file.split('/').pop()}`;
    await download.saveAs(path);
    try {
      const doc = await PDFDocument.load((await import('node:fs')).readFileSync(path));
      downloadInfo = `${download.suggestedFilename()} pages=${doc.getPageCount()}`;
    } catch (e) { downloadInfo = `${download.suggestedFilename()} UNREADABLE: ${e.message}`; }
  }
  console.log(JSON.stringify({ file: file.split('/').pop(), route, outcome, err, meta, downloadInfo, logs }));
  await page.close();
}

const dir = '.scratch/pdf-edge-corpus/files/';
for (const name of ['corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf', 'acroform.pdf', 'attachment.pdf']) {
  await tryFile(dir + name);
}
await tryFile(dir + 'simple-3p.pdf', '/app/pdf-duplicate/');
await browser.close();
