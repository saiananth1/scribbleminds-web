import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-duplicate/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await page.waitForTimeout(1500);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click();
await page.locator('a[download]').first().waitFor({ timeout: 120000 });
console.log('protected-check:');
await page.goto('http://127.0.0.1:4361/app/pdf-duplicate/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/protected.pdf');
await page.waitForTimeout(1500);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
await page.waitForTimeout(2500);
console.log('  protected error:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error], .pdf-error').allInnerTexts()).join(' ').trim()));
// Re-run 60-page duplicate for the export/print limits.
await page.goto('http://127.0.0.1:4361/app/pdf-duplicate/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await page.waitForTimeout(1500);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click();
await page.locator('a[download]').first().waitFor({ timeout: 120000 });
const exportBtn = page.getByRole('button', { name: /Export/ }).first();
if (await exportBtn.count()) { await exportBtn.click(); await page.waitForTimeout(300); await page.getByText(/Image \(\.png\)|PNG/).first().click().catch(() => {}); await page.waitForTimeout(2500); }
console.log('  export error:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error], .pdf-error').allInnerTexts()).join(' ').trim().slice(0, 120)));
await page.getByRole('button', { name: /^Print/ }).first().click().catch(() => {});
await page.waitForTimeout(2500);
console.log('  print error:', JSON.stringify((await page.locator('[role=alert], .wb-error, [data-wb-error], .pdf-error').allInnerTexts()).join(' ').trim().slice(0, 140)));
await browser.close();
