import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
for (const file of ['.scratch/pdf-edge-corpus/files/simple-3p.pdf', '.scratch/pdf-edge-corpus/files/attachment.pdf']) {
  await page.goto('http://127.0.0.1:4361/app/pdf-structure/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1500);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(2500);
  const rows = await page.locator('.wb-table tr').allInnerTexts().catch(() => []);
  console.log(file.split('/').pop(), '->', rows.filter(r => /Fonts|Attachments|Pages/.test(r)).join(' ;; '));
}
await browser.close();
