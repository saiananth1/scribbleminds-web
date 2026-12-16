import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/webp-to-jpg';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
try {
  await page.goto('https://cloudconvert.com/webp-to-jpg', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/cc-landing.png`, fullPage: true });
  console.log('CC title:', await page.title());
  console.log('CC url:', page.url());
  const body = await page.locator('body').innerText().catch(()=>'');
  console.log('CC body head:', body.slice(0, 1200));
  // find file inputs
  const inputs = page.locator('input[type=file]');
  console.log('CC file inputs:', await inputs.count());
  // look for select file button text
  for (const t of ['Select File', 'Select Files']) {
    const b = page.getByText(t, { exact: false });
    console.log(t, 'count:', await b.count());
  }
} catch (e) { console.log('CC ERROR', e.message); try { await page.screenshot({ path: `${out}/cc-landing.png` }); } catch{} }
await browser.close();
