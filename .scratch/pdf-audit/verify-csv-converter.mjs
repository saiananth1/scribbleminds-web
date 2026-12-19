import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-converter/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/quoted-multiline.csv');
await page.waitForTimeout(1200);
await page.locator('[data-run]:visible, [data-wb-run]:visible, button[type=submit]:visible').first().click().catch(() => {});
await page.waitForTimeout(4000);
console.log('alert:', JSON.stringify((await page.locator('[role=alert], .form-error, [data-error]').allInnerTexts()).join(' ').slice(0, 150)));
const link = page.locator('a[download]').first();
console.log('download links:', await link.count());
if (await link.count()) {
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const doc = await getDocument({ data: new Uint8Array(await readFile(await d.path())), useSystemFonts: true }).promise;
  const text = (await (await doc.getPage(1)).getTextContent()).items.flatMap(i => 'str' in i ? [i.str] : []).join(' ');
  console.log('PDF text:', JSON.stringify(text.slice(0, 120)));
}
await browser.close();
