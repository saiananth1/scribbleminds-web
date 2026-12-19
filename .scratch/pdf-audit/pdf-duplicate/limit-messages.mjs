import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-duplicate';
const CORPUS = '.scratch/pdf-edge-corpus/files';

// Build a 20-page PDF (within the documented 100-page input limit) so the
// duplicated output is 40 pages: over the 30-page print/export limit but under 100.
const out = await PDFDocument.create();
for (const [name, take] of [['twelve-pages.pdf', 12], ['simple-3p.pdf', 3], ['one-page.pdf', 1], ['images.pdf', 2], ['tables.pdf', 2]]) {
  const src = await PDFDocument.load(fs.readFileSync(`${CORPUS}/${name}`));
  const pages = await out.copyPages(src, src.getPageIndices().slice(0, take));
  for (const p of pages) out.addPage(p);
}
const twenty = await out.save();
fs.writeFileSync(`${OUT}/twenty-pages.pdf`, twenty);
console.log('twenty-pages.pdf pages:', (await PDFDocument.load(twenty)).getPageCount());

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(e.message));
await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
await page.locator('input[type=file]').setInputFiles(`${OUT}/twenty-pages.pdf`);
await page.waitForTimeout(300);
await page.locator('[data-wb-run]').click();
await page.waitForSelector('[data-wb-meta]:not([hidden])', { timeout: 120000 });
console.log('meta:', await page.locator('[data-wb-meta]').textContent());
const sec = page.locator('.editor-secondary-row');
await sec.getByRole('button', { name: 'Export As', exact: true }).click();
await page.locator('[data-compress-export-menu]').getByRole('menuitem', { name: 'Image (.png)' }).click();
await page.waitForFunction(() => /30 pages|100 pages/.test(document.querySelector('[data-wb-error]')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
console.log('Export As message:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));
await sec.getByRole('button', { name: /^Print result/ }).click();
await page.waitForFunction(() => /30 pages|100 pages/.test(document.querySelector('[data-wb-error]')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
console.log('Print message:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));
console.log('console logs:', JSON.stringify(logs));
await page.screenshot({ path: `${OUT}/shots/forty-pages-limit-messages.png`, fullPage: true });
await browser.close();
