import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/webp-to-jpg';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
try {
  await page.goto('https://cloudconvert.com/webp-to-jpg', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);
  const inputs = page.locator('input[type=file]');
  await inputs.first().setInputFiles(['tests/fixtures/image-tools/rgba.webp']);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${out}/cc-uploaded.png`, fullPage: true });
  console.log('after upload url:', page.url());
  console.log('body:', (await page.locator('body').innerText()).slice(0, 2500));
  // enumerate buttons
  const btns = page.locator('button');
  const n = await btns.count();
  console.log('button count:', n);
  for (let i = 0; i < Math.min(n, 25); i++) {
    const t = (await btns.nth(i).innerText().catch(()=> '')).replace(/\s+/g,' ').slice(0,80);
    console.log(`btn[${i}]:`, JSON.stringify(t));
  }
} catch (e) { console.log('CC2 ERROR', e.message); }
await browser.close();
