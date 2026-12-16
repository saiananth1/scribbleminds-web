const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

(async () => {
  const out = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/extract-pdf-images';
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const shot = async (page, name) => {
    await page.screenshot({ path: path.join(out, name), fullPage: false });
    console.log('SHOT ' + name + ' url=' + page.url());
  };
  const fixture = path.join(out, 'input.pdf');

  // --- Ours: click Download JPG, capture download ---
  const app = await ctx.newPage();
  try {
    await app.goto('http://127.0.0.1:4321/app/extract-pdf-images/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await app.waitForTimeout(1200);
    await app.locator('input[type="file"]').first().setInputFiles(fixture);
    await app.waitForTimeout(2500);
    await app.locator('[data-run]').first().click();
    await app.waitForTimeout(3000);
    const dlBtn = app.locator('button').filter({ hasText: 'Download JPG' }).first();
    console.log('OURS dl button count=' + await app.locator('button').filter({ hasText: 'Download JPG' }).count());
    const shareBtn = app.locator('button').filter({ hasText: 'Share privately' }).first();
    console.log('OURS share button present=' + (await shareBtn.count()));
    const resultName = await app.locator('[data-results]').first().textContent().catch(() => '');
    console.log('OURS result text=' + (resultName || '').trim().replace(/\s+/g, ' ').slice(0, 300));
    const dlPromise = app.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await dlBtn.click();
    const dl = await dlPromise;
    if (dl) {
      const fname = dl.suggestedFilename();
      const dest = path.join(out, 'download-ours-' + fname);
      await dl.saveAs(dest);
      console.log('OURS DOWNLOAD file=' + fname + ' size=' + fs.statSync(dest).size);
    } else {
      console.log('OURS DOWNLOAD no download event fired');
    }
    await shot(app, '08-ours-after-download-click.png');
    // zoom controls + upload again + clear
    console.log('OURS zoom out=' + await app.locator('button').filter({ hasText: '−' }).count() + ' fit=' + await app.locator('button').filter({ hasText: 'Fit' }).count());
    const uploadAgain = app.locator('button').filter({ hasText: 'Upload again' }).first();
    console.log('OURS upload-again present=' + (await uploadAgain.count()));
    const clearBtn = app.locator('button').filter({ hasText: 'Clear selection' }).first();
    if (await clearBtn.count()) {
      await clearBtn.click();
      await app.waitForTimeout(1000);
      await shot(app, '09-ours-after-clear.png');
      console.log('OURS after clear run visible=' + await app.locator('[data-run]').first().count());
    }
  } catch (e) { console.log('OURS DL ERR ' + e.message); }

  // --- Competitor: convert entire pages (free), observe download ---
  const comp = await ctx.newPage();
  try {
    await comp.goto('https://smallpdf.com/pdf-to-jpg', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await comp.waitForTimeout(2500);
    await comp.locator('input[type="file"]').first().setInputFiles(fixture, { timeout: 10000 });
    await comp.waitForTimeout(5000);
    // click the Pro "Extract images only" option to see blocker
    const extractOpt = comp.locator('text=Extract images only').first();
    console.log('COMP extract-option visible=' + (await extractOpt.count()));
    if (await extractOpt.count()) {
      await extractOpt.click().catch((e) => console.log('extract click err ' + e.message));
      await comp.waitForTimeout(2000);
      await shot(comp, '10-competitor-extract-pro-blocker.png');
      const modalText = await comp.locator('body').first().textContent().catch(() => '');
      const proHit = (modalText || '').match(/(Pro|pro|trial|upgrade|plan)[^.]{0,120}/);
      console.log('COMP pro blocker snippet=' + (proHit ? proHit[0].slice(0, 200) : 'none found'));
    }
    // re-select free option and convert
    const entireOpt = comp.locator('text=Convert entire pages').first();
    if (await entireOpt.count()) { await entireOpt.click().catch(() => {}); await comp.waitForTimeout(800); }
    const convertBtn = comp.locator('button').filter({ hasText: 'Convert' }).last();
    console.log('COMP convert btn present=' + (await convertBtn.count()));
    await convertBtn.click().catch((e) => console.log('convert click err ' + e.message));
    await comp.waitForTimeout(8000);
    await shot(comp, '11-competitor-result.png');
    console.log('COMP URL after convert: ' + comp.url());
    const dlBtns = await comp.locator('button, a').allTextContents().catch(() => []);
    console.log('COMP result buttons=' + JSON.stringify(dlBtns.map((b) => b.trim()).filter(Boolean).slice(0, 30)));
    // attempt download click
    const dlBtn = comp.locator('button, a').filter({ hasText: /Download/i }).first();
    console.log('COMP download control present=' + (await dlBtn.count()));
    if (await dlBtn.count()) {
      const cdlPromise = comp.waitForEvent('download', { timeout: 15000 }).catch(() => null);
      await dlBtn.click().catch((e) => console.log('comp dl click err ' + e.message));
      await comp.waitForTimeout(4000);
      await shot(comp, '12-competitor-after-download-click.png');
      const cdl = await cdlPromise;
      if (cdl) {
        console.log('COMP DOWNLOAD file=' + cdl.suggestedFilename());
        const dest = path.join(out, 'download-comp-' + cdl.suggestedFilename().replace(/[^A-Za-z0-9._-]/g, '_'));
        await cdl.saveAs(dest);
        console.log('COMP DOWNLOAD size=' + fs.statSync(dest).size);
      } else {
        console.log('COMP DOWNLOAD no download event (possible paywall/login gate)');
        const bodyT = await comp.locator('body').first().textContent().catch(() => '');
        const gate = (bodyT || '').match(/(Sign up|Log in|free trial|Pro|limit)[^.]{0,100}/i);
        console.log('COMP gate snippet=' + (gate ? gate[0].slice(0, 250) : 'none'));
      }
    }
  } catch (e) { console.log('COMP ERR ' + e.message); }

  await browser.close();
  console.log('DONE follow-up');
})().catch((e) => { console.error('FATAL ' + e.message); process.exit(1); });
