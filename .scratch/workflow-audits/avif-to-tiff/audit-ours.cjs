const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve('.scratch/workflow-audits/avif-to-tiff');
const shot = async (page, name) => {
  const p = path.join(OUT, name);
  await page.screenshot({ path: p, fullPage: false });
  console.log('SHOT', p, await page.title());
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();

  // 1. Public landing
  await page.goto('http://127.0.0.1:4321/image-tools/avif-to-tiff/', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('PUB GOTO ERR', e.message));
  await page.waitForTimeout(1500);
  await shot(page, '01-ours-public-landing.png');
  console.log('PUB URL', page.url());

  // 2. App page
  await page.goto('http://127.0.0.1:4321/app/avif-to-tiff/', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('APP GOTO ERR', e.message));
  await page.waitForTimeout(1500);
  await shot(page, '02-ours-app-upload-empty.png');
  console.log('APP URL', page.url());

  // Find file input and upload fixture
  const inputs = await page.$$('input[type="file"]');
  console.log('FILE INPUTS', inputs.length);
  if (inputs.length > 0) {
    await inputs[0].setInputFiles(path.resolve('tests/fixtures/image-tools/rgba.avif'));
    await page.waitForTimeout(2500);
    await shot(page, '03-ours-app-after-upload.png');
    const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 3000));
    console.log('AFTER UPLOAD TEXT:\n' + bodyText);
  }

  // Find and click Convert button
  const buttons = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map(b => b.innerText.trim()).filter(Boolean));
  console.log('BUTTONS', JSON.stringify(buttons));
  const convertBtn = page.getByRole('button', { name: /convert/i });
  if (await convertBtn.count() > 0) {
    await convertBtn.first().click();
    await page.waitForTimeout(1000);
    await shot(page, '04-ours-app-processing.png');
    // wait for result/download
    await page.waitForTimeout(8000);
    await shot(page, '05-ours-app-result.png');
    const bodyText2 = await page.evaluate(() => document.body.innerText.slice(0, 3000));
    console.log('AFTER CONVERT TEXT:\n' + bodyText2);
  } else {
    console.log('NO CONVERT BUTTON FOUND');
  }

  // Try download
  const dlBtn = page.getByRole('button', { name: /download/i });
  const linkDl = page.locator('a[download], a[href$=".tiff"], a[href$=".tif"]');
  console.log('DL buttons', await dlBtn.count(), 'links', await linkDl.count());
  const hrefs = await page.evaluate(() => Array.from(document.querySelectorAll('a')).map(a => ({ t: a.innerText.trim().slice(0,60), h: (a.getAttribute('href')||'').slice(0,120), d: a.getAttribute('download') })).filter(x => x.t || x.h));
  console.log('LINKS', JSON.stringify(hrefs, null, 1).slice(0, 2000));

  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
