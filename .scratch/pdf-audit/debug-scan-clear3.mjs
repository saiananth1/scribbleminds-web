import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto('http://127.0.0.1:4361/pdf-tools/scan-to-pdf/');
await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await page.waitForTimeout(2500);
const visible = await page.evaluate(() => [...document.querySelectorAll('button')]
  .filter(b => b.getBoundingClientRect().width > 0)
  .map(b => `${b.className} :: ${b.textContent.trim().slice(0, 40)}`));
console.log(visible.join('\n'));
await browser.close();
