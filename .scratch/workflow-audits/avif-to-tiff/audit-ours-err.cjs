const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve('.scratch/workflow-audits/avif-to-tiff');
fs.writeFileSync(path.join(OUT, 'not-an-image.txt'), 'this is not an image file');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4321/app/avif-to-tiff/', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('GOTO ERR', e.message));
  await page.waitForTimeout(1200);
  await page.locator('input[type="file"]').first().setInputFiles(path.join(OUT, 'not-an-image.txt'));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, '06-ours-app-invalid-file.png') });
  const t = await page.evaluate(() => document.body.innerText.slice(0, 2000));
  console.log('INVALID FILE TEXT:\n' + t);
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
