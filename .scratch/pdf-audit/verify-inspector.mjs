import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function inspect(file) {
  await page.goto('http://127.0.0.1:4361/app/pdf-inspector/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(2500);
  const rows = await page.locator('.wb-table tr').allInnerTexts().catch(() => []);
  return rows.filter(r => /Creator|Created|Title/.test(r));
}
console.log('protected:', await inspect('.scratch/pdf-edge-corpus/files/protected.pdf'));
console.log('simple-3p:', await inspect('.scratch/pdf-edge-corpus/files/simple-3p.pdf'));
await browser.close();
