import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
async function check(file) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await page.goto(`${BASE}/app/pdf-color-space/`);
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1500);
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(2500);
  const err = await page.locator('[role=alert], .wb-error, [data-wb-error], .pdf-error').first().innerText().catch(() => '');
  const rows = await page.locator('.wb-table tr').allInnerTexts().catch(() => []);
  console.log(file.split('/').pop(), '->', JSON.stringify(err.slice(0, 90)), '| rows:', rows.length ? rows.slice(-2) : 'none');
}
await check('.scratch/pdf-edge-corpus/files/zero-byte.pdf');
await check('.scratch/pdf-edge-corpus/files/not-a-pdf.pdf');
await check('.scratch/pdf-edge-corpus/files/protected.pdf');
await check('.scratch/pdf-edge-corpus/files/images.pdf');
await browser.close();
