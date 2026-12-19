import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto('http://127.0.0.1:4361/pdf-tools/scan-to-pdf/');
await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await page.waitForTimeout(2500);
console.log(await page.evaluate(() => {
  const clear = document.querySelector('[data-clear]');
  const chain = [];
  for (let el = clear; el && chain.length < 8; el = el.parentElement) chain.push(`${el.tagName}.${el.className}${el.hidden ? '[hidden]' : ''}${getComputedStyle(el).display === 'none' ? '[display:none]' : ''}`);
  return { text: clear?.textContent?.trim(), rect: clear?.getBoundingClientRect(), chain };
}));
await browser.close();
