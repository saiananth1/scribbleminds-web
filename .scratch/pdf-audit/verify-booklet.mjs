import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(file) {
  await page.goto('http://127.0.0.1:4361/app/pdf-booklet/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1500);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click();
  const link = page.locator('a[download]').first();
  try { await link.waitFor({ timeout: 60000 }); } catch {
    return { error: (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ') };
  }
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { bytes: await readFile(await d.path()) };
}
const rot = await run('.scratch/pdf-edge-corpus/files/rotated.pdf');
if (rot.bytes) {
  const doc = await PDFDocument.load(rot.bytes);
  console.log('rotated: sheets', doc.getPageCount(), 'rotations', doc.getPages().map(p => p.getRotation().angle));
} else console.log('rotated:', JSON.stringify(rot));
const prot = await run('.scratch/pdf-edge-corpus/files/protected.pdf');
console.log('protected:', prot.bytes ? `downloaded ${prot.bytes.length} bytes` : JSON.stringify(prot.error));
await browser.close();
