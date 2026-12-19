import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto('http://127.0.0.1:4361/pdf-tools/scan-to-pdf/');
await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await page.waitForTimeout(2000);
const clear = page.getByRole('button', { name: /Clear selection/ });
console.log('clear count:', await clear.count(), 'visible:', await clear.first().isVisible().catch(() => false));
if (await clear.first().isVisible().catch(() => false)) {
  await clear.first().click();
  await page.waitForTimeout(800);
  console.log('after clear, workspace active:', await page.evaluate(() => document.body.classList.contains('tool-workspace-active')));
}
await browser.close();
