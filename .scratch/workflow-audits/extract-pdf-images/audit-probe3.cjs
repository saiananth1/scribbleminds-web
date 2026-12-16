const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

(async () => {
  const out = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/extract-pdf-images';
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const fixture = path.join(out, 'input.pdf');

  // --- Ours: inspect result DOM + click actual download control ---
  const app = await ctx.newPage();
  try {
    await app.goto('http://127.0.0.1:4321/app/extract-pdf-images/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await app.waitForTimeout(1200);
    await app.locator('input[type="file"]').first().setInputFiles(fixture);
    await app.waitForTimeout(2500);
    await app.locator('[data-run]').first().click();
    await app.waitForTimeout(3000);
    const html = await app.locator('[data-results]').first().innerHTML().catch(() => 'no-data-results');
    console.log('OURS results HTML=' + html.slice(0, 1500));
    const dlControl = app.locator('[data-results] a, [data-results] button').first();
    console.log('OURS result control count=' + await app.locator('[data-results] a, [data-results] button').count() + ' tag=' + await dlControl.evaluate((e) => e.tagName + '|' + e.textContent.trim().slice(0, 40)).catch(() => 'err'));
    const dlPromise = app.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await dlControl.click().catch((e) => console.log('dl click err ' + e.message));
    const dl = await dlPromise;
    if (dl) {
      const fname = dl.suggestedFilename();
      const dest = path.join(out, 'download-ours-' + fname);
      await dl.saveAs(dest);
      const got = fs.statSync(dest);
      const want = fs.statSync('/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/rgb.jpg');
      console.log('OURS DOWNLOAD file=' + fname + ' size=' + got.size + ' source-jpg=' + want.size + ' byte-identical-possible=' + (got.size === want.size));
    } else {
      console.log('OURS DOWNLOAD no download event fired');
      await app.waitForTimeout(2000);
      const after = await app.locator('[data-results]').first().textContent().catch(() => '');
      console.log('OURS after click text=' + (after || '').trim().replace(/\s+/g, ' ').slice(0, 200));
    }
    await app.screenshot({ path: path.join(out, '08-ours-after-download-click.png'), fullPage: false });
  } catch (e) { console.log('OURS ERR ' + e.message); }

  // --- Competitor: Convert with "Extract images only" selected -> gate? ---
  const comp = await ctx.newPage();
  try {
    await comp.goto('https://smallpdf.com/pdf-to-jpg', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await comp.waitForTimeout(2500);
    await comp.locator('input[type="file"]').first().setInputFiles(fixture, { timeout: 10000 });
    await comp.waitForTimeout(5000);
    await comp.locator('text=Extract images only').first().click().catch(() => {});
    await comp.waitForTimeout(800);
    const convertBtn = comp.locator('button').filter({ hasText: 'Convert' }).last();
    await convertBtn.click().catch((e) => console.log('convert click err ' + e.message));
    await comp.waitForTimeout(8000);
    await comp.screenshot({ path: path.join(out, '13-competitor-extract-only-result.png'), fullPage: false });
    console.log('COMP extract-only URL: ' + comp.url());
    const bodyT = await comp.locator('body').first().textContent().catch(() => '');
    const gate = (bodyT || '').replace(/\s+/g, ' ').match(/(Pro[^.]{0,150}|7-day[^.]{0,100}|free trial[^.]{0,100}|Sign up[^.]{0,100}|payment[^.]{0,100})/i);
    console.log('COMP extract-only gate=' + (gate ? gate[0].slice(0, 300) : 'NO GATE TEXT FOUND'));
    const btns = await comp.locator('button, a').allTextContents().catch(() => []);
    console.log('COMP extract-only controls=' + JSON.stringify(btns.map((b) => b.trim()).filter(Boolean).slice(0, 30)));
  } catch (e) { console.log('COMP ERR ' + e.message); }

  await browser.close();
  console.log('DONE probe3');
})().catch((e) => { console.error('FATAL ' + e.message); process.exit(1); });
