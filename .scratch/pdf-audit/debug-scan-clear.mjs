import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto('http://127.0.0.1:4361/pdf-tools/scan-to-pdf/');
await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await page.waitForTimeout(2500);
console.log(await page.evaluate(() => {
  const clear = document.querySelector('[data-clear]');
  const toolbar = document.querySelector('.preview-toolbar');
  return {
    bodyClasses: document.body.className,
    clearParent: clear?.parentElement?.className,
    clearHidden: clear?.hidden,
    toolbarExists: Boolean(toolbar),
    hasConverterWorkspace: document.querySelector('form')?.hasAttribute('data-converter-workspace'),
  };
}));
await browser.close();
