import { chromium } from 'playwright';
import path from 'node:path';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-version/shots');
const browser = await chromium.launch();
for (const [name, viewport] of [['app-empty-desktop', { width: 1440, height: 1000 }], ['app-empty-mobile', { width: 390, height: 844 }], ['app-result-desktop', { width: 1440, height: 1000 }], ['app-result-mobile', { width: 390, height: 844 }], ['app-error-desktop', { width: 1440, height: 1000 }], ['app-error-mobile', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4361/app/pdf-version/');
  await page.waitForTimeout(600);
  if (name.includes('result')) {
    await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'tables.pdf'));
    await page.locator('.wb-table').waitFor({ timeout: 25000 });
    await page.waitForTimeout(600);
  }
  if (name.includes('error')) {
    await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'corrupt.pdf'));
    await page.locator('[data-wb-error]').waitFor({ state: 'visible', timeout: 25000 });
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  await ctx.close();
}
await browser.close();
console.log('done');
