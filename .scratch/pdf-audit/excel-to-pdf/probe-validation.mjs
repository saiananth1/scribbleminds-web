import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome' });
for (const vp of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  await page.locator('input[type=file]').setInputFiles({ name: 'big.xlsx', mimeType: XLSX, buffer: Buffer.alloc(11 * 1024 * 1024, 0) });
  console.log(vp.width, 'oversize:', JSON.stringify((await page.locator('[data-group-error]').innerText()).trim()));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log(vp.width, 'overflow after error:', overflow);
  await page.screenshot({ path: `.scratch/pdf-audit/excel-to-pdf/shots/errors-${vp.width}.png`, fullPage: true });
  await page.close();
}
await browser.close();
