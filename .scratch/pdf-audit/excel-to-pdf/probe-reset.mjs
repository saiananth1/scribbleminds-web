import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome' });
const budget = await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/budget.xlsx');
for (const vp of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  await page.locator('input[type=file]').setInputFiles({ name: 'budget.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: budget });
  await page.waitForSelector('[data-generic-workspace]:not([hidden])');
  try {
    await page.getByRole('button', { name: 'Reset tool' }).click({ timeout: 8000 });
    console.log(vp.width, 'Reset tool clicked:', {
      workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
      dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
    });
  } catch (e) {
    console.log(vp.width, 'Reset tool FAILED:', String(e).split('\n')[0]);
  }
  await page.close();
}
await browser.close();
