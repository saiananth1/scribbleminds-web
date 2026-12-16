const { chromium } = require('playwright');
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
  await page.screenshot({ path: path.join(OUT, 'cc-01-landing.png') });
  console.log('CC URL', page.url(), '| TITLE', await page.title());
  const body = await page.evaluate(() => document.body.innerText.slice(0, 2500));
  console.log('CC LANDING TEXT:\n' + body);

  // find file inputs / Select File button
  const inputs = await page.$$('input[type="file"]');
  console.log('CC FILE INPUTS', inputs.length);
  const btns = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim().slice(0, 50)).filter(Boolean).slice(0, 30));
  console.log('CC BUTTONS', JSON.stringify(btns));

  if (inputs.length > 0) {
    await inputs[0].setInputFiles(path.resolve('tests/fixtures/image-tools/rgba.avif'));
    await page.waitForTimeout(6000);
    await page.screenshot({ path: path.join(OUT, 'cc-02-after-upload.png') });
    const t2 = await page.evaluate(() => document.body.innerText.slice(0, 3000));
    console.log('CC AFTER UPLOAD:\n' + t2);
    // look for Convert button
    const cbtns = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim().slice(0, 50)).filter(Boolean).slice(0, 30));
    console.log('CC BUTTONS2', JSON.stringify(cbtns));
  } else {
    // try clicking Select File to reveal input
    const sel = page.locator('button, a', { hasText: /select file/i }).first();
    if (await sel.count() > 0) {
      console.log('clicking Select File');
      await sel.click().catch(e => console.log('CLICK ERR', e.message));
      await page.waitForTimeout(3000);
      const inputs2 = await page.$$('input[type="file"]');
      console.log('CC FILE INPUTS AFTER CLICK', inputs2.length);
      await page.screenshot({ path: path.join(OUT, 'cc-02-after-select-click.png') });
    }
  }
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
