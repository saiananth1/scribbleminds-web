import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/webp-to-jpg';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
try {
  await page.goto('https://cloudconvert.com/webp-to-jpg', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.locator('input[type=file]').first().setInputFiles(['tests/fixtures/image-tools/rgba.webp']);
  await page.waitForTimeout(4000);
  // open Options
  await page.getByRole('button', { name: /options/i }).first().click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/cc-options.png`, fullPage: true });
  console.log('OPTIONS body:', (await page.locator('body').innerText()).slice(0, 3000));
  // close options (click again or a close/save)
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  // click Convert
  await page.getByRole('button', { name: /^convert$/i }).last().click();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/cc-processing.png`, fullPage: true });
  console.log('AFTER CONVERT body:', (await page.locator('body').innerText()).slice(0, 2500));
  console.log('url:', page.url());
} catch (e) { console.log('CC3 ERROR', e.message); try{await page.screenshot({path:`${out}/cc-error.png`,fullPage:true});}catch{} }
await browser.close();
