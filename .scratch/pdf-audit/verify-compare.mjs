import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const A = '.scratch/pdf-edge-corpus/files/simple-3p.pdf';
const B = '.scratch/pdf-edge-corpus/files/twelve-pages.pdf';
async function load(files) {
  await page.goto('http://127.0.0.1:4361/app/pdf-compare/');
  await page.locator('input[type=file]').first().setInputFiles(files);
  await page.waitForTimeout(4000);
}
await load([A, B]);
const rows = await page.locator('.wb-table tr').allInnerTexts();
console.log('summary:', await page.locator('[data-wb-meta], .wb-meta').innerText().catch(() => ''));
console.log('page 4 row:', rows[4]);
await load([A, '.scratch/pdf-edge-corpus/files/corrupt.pdf']);
console.log('corrupt error:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ')));
await load([A, B, '.scratch/pdf-edge-corpus/files/one-page.pdf']);
console.log('3-file error:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ')));
await browser.close();
