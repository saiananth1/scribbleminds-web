import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:4361/app/pdf-margins/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/rotated.pdf');
await page.waitForTimeout(1500);
console.log('run visible:', await page.locator('[data-run]:visible, [data-wb-run]:visible').count());
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(e => console.log('click', e.message.slice(0, 80)));
await page.waitForTimeout(3000);
console.log('errors:', await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts());
console.log('links:', await page.locator('a[download]').allInnerTexts());
const link = page.locator('a[download]').first();
if (await link.count()) {
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile(await d.path());
  console.log('bytes:', bytes.length, bytes.subarray(0, 8).toString());
  try { const doc = await PDFDocument.load(bytes); console.log('pages', doc.getPageCount()); } catch (e) { console.log('load error', e.message); }
}
await browser.close();
