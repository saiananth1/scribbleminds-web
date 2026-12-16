import { chromium } from '@playwright/test';
const browser = await chromium.launch();
for (const [name, width] of [['320px', 320], ['desktop', 1280]]) {
  const page = await browser.newPage({ viewport: { width, height: 1000 } });
  await page.goto('http://127.0.0.1:4818/pdf-tools/split-pdf/');
  await page.locator('.route-table').screenshot({ path: `.scratch/split-pdf-landing-qa/route-table-${name}.png` });
  await page.close();
}
await browser.close();
console.log('done');
