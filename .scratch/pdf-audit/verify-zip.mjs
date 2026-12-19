import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
for (const [label, file] of [
  ['20 in folders', '.scratch/pdf-audit/zip-to-pdf/fixtures/twenty-in-folders.zip'],
  ['20 flat', '.scratch/pdf-audit/zip-to-pdf/fixtures/twenty-in-folders-nodirs.zip'],
]) {
  await page.goto('http://127.0.0.1:4361/app/zip-to-pdf/');
  await page.locator('input[type=file]').first().setInputFiles(file).catch(() => {});
  await page.waitForTimeout(1200);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(6000);
  const err = (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').trim();
  console.log(label, '->', err ? JSON.stringify(err.slice(0, 100)) : `download links ${await page.locator('a[download]').count()}`);
}
await browser.close();
