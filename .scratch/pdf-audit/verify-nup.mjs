import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-n-up/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/rotated.pdf');
await page.waitForTimeout(1500);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click();
const link = page.locator('a[download]').first();
await link.waitFor({ timeout: 60000 });
const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
const bytes = await readFile(await d.path());
await writeFile('.scratch/pdf-audit/nup-out.pdf', bytes);
// Single-page source PDFs for reference thumbnails.
const src = await PDFDocument.load(await readFile('.scratch/pdf-edge-corpus/files/rotated.pdf'));
for (const n of [2, 4]) {
  const one = await PDFDocument.create();
  const [p] = await one.copyPages(src, [n - 1]);
  one.addPage(p);
  await writeFile(`.scratch/pdf-audit/src-p${n}.pdf`, await one.save());
}
console.log('sheets:', (await PDFDocument.load(bytes)).getPageCount());
await browser.close();
