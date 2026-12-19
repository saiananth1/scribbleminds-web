import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(file, name) {
  await page.goto('http://127.0.0.1:4361/app/txt-to-pdf/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1200);
  await page.locator('[data-run]:visible, [data-wb-run]:visible, button[type=submit]:visible').first().click().catch(() => {});
  await page.waitForTimeout(3000);
  const link = page.locator('a[download]').first();
  const err = (await page.locator('[role=alert], .wb-error, [data-wb-error], .form-error').allInnerTexts()).join(' ').trim();
  if (!(await link.count())) return `ERROR: ${err.slice(0, 110)}`;
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const doc = await PDFDocument.load(await readFile(await d.path()));
  return `ok ${doc.getPageCount()} pages`;
}
console.log('2400 lines + trailing newline ->', await run('.scratch/pdf-audit/txt-to-pdf/fixtures/cap-2400-trailing-newline.txt'));
console.log('khmer ->', await run('.scratch/pdf-audit/txt-to-pdf/fixtures/khmer.txt'));
console.log('unicode.txt ->', await run('.scratch/pdf-edge-corpus/files/unicode.txt'));
await browser.close();
