const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve('.scratch/workflow-audits/avif-to-tiff');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();

  await page.goto('http://127.0.0.1:4321/app/avif-to-tiff/', { waitUntil: 'networkidle', timeout: 30000 }).catch(e => console.log('GOTO ERR', e.message));
  await page.waitForTimeout(1200);
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles(path.resolve('tests/fixtures/image-tools/rgba.avif'));
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /convert/i }).first().click();
  await page.waitForTimeout(9000);

  // Find download control (any element)
  const dlInfo = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('a,button')).map(el => ({
      tag: el.tagName, text: (el.innerText || '').trim().slice(0, 40),
      href: (el.getAttribute('href') || '').slice(0, 80), dl: el.getAttribute('download')
    })).filter(x => /download|share|save/i.test(x.text));
    return els;
  });
  console.log('DL CONTROLS', JSON.stringify(dlInfo));

  // Click Download image and capture download
  const dlEl = page.locator('a,button', { hasText: /download image/i }).first();
  console.log('DL LOCATOR COUNT', await page.locator('a,button', { hasText: /download image/i }).count());
  try {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      dlEl.click(),
    ]);
    const p = await download.path();
    const suggested = download.suggestedFilename();
    console.log('DOWNLOAD suggested=', suggested, 'tmp=', p);
    const buf = fs.readFileSync(p);
    fs.writeFileSync(path.join(OUT, 'ours-result-' + suggested), buf);
    console.log('SIZE', buf.length, 'MAGIC', buf.slice(0, 4), 'ASCII', buf.slice(0, 4).toString('latin1'));
  } catch (e) { console.log('DOWNLOAD ERR', e.message); }

  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
