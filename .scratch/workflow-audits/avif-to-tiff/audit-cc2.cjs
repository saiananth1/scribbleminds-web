const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve('.scratch/workflow-audits/avif-to-tiff');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  try {
    await page.goto('https://cloudconvert.com/avif-to-tiff', { waitUntil: 'domcontentloaded', timeout: 45000 });
  } catch (e) { console.log('GOTO ERR', e.message); }
  await page.waitForTimeout(4000);
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles(path.resolve('tests/fixtures/image-tools/rgba.avif'));
  await page.waitForTimeout(5000);

  // Open Options panel
  const optBtn = page.locator('button', { hasText: /options/i }).first();
  console.log('OPTIONS BTN COUNT', await page.locator('button', { hasText: /options/i }).count());
  if (await optBtn.count() > 0) {
    await optBtn.click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, 'cc-03-options.png') });
    const optText = await page.evaluate(() => document.body.innerText.slice(0, 4000));
    console.log('OPTIONS PANEL TEXT:\n' + optText);
    // close options (Esc or click again)
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
  }

  // Click main Convert
  const convBtn = page.locator('button', { hasText: /^convert$/i }).last();
  console.log('CONVERT BTN COUNT', await page.locator('button', { hasText: /^convert$/i }).count());
  await convBtn.click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(OUT, 'cc-04-processing.png') });
  const procText = await page.evaluate(() => document.body.innerText.slice(0, 2500));
  console.log('PROCESSING TEXT:\n' + procText);

  // Wait for download link (up to 60s)
  try {
    await page.waitForSelector('a:has-text("Download")', { timeout: 60000 });
    console.log('DOWNLOAD LINK APPEARED');
  } catch (e) { console.log('NO DOWNLOAD LINK within 60s'); }
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT, 'cc-05-result.png') });
  const resText = await page.evaluate(() => document.body.innerText.slice(0, 3500));
  console.log('RESULT TEXT:\n' + resText);

  const dl = page.locator('a', { hasText: /download/i }).first();
  console.log('DL LINK COUNT', await page.locator('a', { hasText: /download/i }).count());
  if (await dl.count() > 0) {
    const href = await dl.getAttribute('href');
    console.log('DL HREF', (href || '').slice(0, 200));
    try {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }),
        dl.click(),
      ]);
      const p = await download.path();
      const buf = fs.readFileSync(p);
      fs.writeFileSync(path.join(OUT, 'cc-result-' + download.suggestedFilename()), buf);
      console.log('CC DOWNLOAD OK suggested=', download.suggestedFilename(), 'size=', buf.length, 'magic=', buf.slice(0, 6).toString('latin1'));
    } catch (e) { console.log('CC DOWNLOAD ERR', e.message); }
  }
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
