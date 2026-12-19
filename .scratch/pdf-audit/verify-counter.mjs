import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
for (const [label, file] of [
  ['rotated', '.scratch/pdf-edge-corpus/files/rotated.pdf'],
  ['mixed-sizes', '.scratch/pdf-edge-corpus/files/mixed-sizes.pdf'],
  ['zero-page', '.scratch/pdf-audit/pdf-page-counter/zero-page.pdf'],
]) {
  await page.goto('http://127.0.0.1:4361/app/pdf-page-counter/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(2500);
  const rows = await page.locator('.wb-table tr').allInnerTexts().catch(() => []);
  const err = (await page.locator('[role=alert], .wb-error, [data-wb-error]').allInnerTexts()).join(' ').trim();
  console.log(label, '->', err ? JSON.stringify(err.slice(0, 100)) : rows.slice(0, 8).map(r => r.replaceAll('\t', ' | ')).join(' ;; '));
}
await browser.close();
