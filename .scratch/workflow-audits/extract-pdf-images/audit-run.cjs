const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

(async () => {
  const out = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/extract-pdf-images';
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const log = [];
  const shot = async (page, name) => {
    const p = path.join(out, name);
    await page.screenshot({ path: p, fullPage: false });
    log.push(name);
    console.log('SHOT ' + name + ' url=' + page.url());
  };
  const fixture = path.join(out, 'input.pdf');
  const emptyFixture = path.join(out, 'input-no-images.pdf');
  console.log('fixture size=' + fs.statSync(fixture).size + ' empty size=' + fs.statSync(emptyFixture).size);

  // 1. Our public page
  const pub = await ctx.newPage();
  try {
    await pub.goto('http://127.0.0.1:4321/pdf-tools/extract-pdf-images/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await pub.waitForTimeout(1500);
    await shot(pub, '01-ours-public-landing.png');
    console.log('PUB TITLE: ' + await pub.title());
    const h1 = await pub.locator('h1').first().textContent().catch(() => 'n/a');
    console.log('PUB H1: ' + (h1 || '').trim().slice(0, 120));
  } catch (e) { console.log('PUB ERR ' + e.message); }

  // 2. Our app page
  const app = await ctx.newPage();
  try {
    await app.goto('http://127.0.0.1:4321/app/extract-pdf-images/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await app.waitForTimeout(1500);
    await shot(app, '02-ours-app-landing.png');
    console.log('APP TITLE: ' + await app.title());
    const pickers = await app.locator('input[type="file"]').count();
    console.log('APP file inputs=' + pickers);
    const chooseText = await app.locator('[data-choose]').first().textContent().catch(() => 'n/a');
    console.log('APP choose text=' + (chooseText || '').trim().slice(0, 120));
    const runBefore = app.locator('[data-run]').first();
    console.log('APP run visible before upload=' + await runBefore.count());

    // upload fixture with embedded JPEGs
    await app.locator('input[type="file"]').first().setInputFiles(fixture);
    await app.waitForTimeout(3000);
    await shot(app, '03-ours-app-workspace.png');
    console.log('APP status=' + ((await app.locator('[data-status]').first().textContent().catch(() => '')) || '').trim().slice(0, 300));
    console.log('APP preview status=' + ((await app.locator('[data-preview-status]').first().textContent().catch(() => '')) || '').trim().slice(0, 300));
    const buttons = await app.locator('button').allTextContents().catch(() => []);
    console.log('APP buttons=' + JSON.stringify(buttons.map((b) => b.trim()).filter(Boolean).slice(0, 30)));
    const runBtn = app.locator('[data-run]').first();
    console.log('APP run text=' + ((await runBtn.textContent().catch(() => 'n/a')) || '').trim());
    console.log('APP run disabled=' + await runBtn.isDisabled().catch(() => 'err'));

    // click run, capture download
    const dlPromise = app.waitForEvent('download', { timeout: 25000 }).catch(() => null);
    await runBtn.click().catch((e) => console.log('run click err ' + e.message));
    await app.waitForTimeout(3500);
    await shot(app, '04-ours-app-result.png');
    console.log('APP results hidden=' + await app.locator('[data-results]').first().isHidden().catch(() => 'err'));
    const dlLinks = await app.locator('[data-downloads] a').allTextContents().catch(() => []);
    console.log('APP download links=' + JSON.stringify(dlLinks.map((t) => t.trim()).slice(0, 10)));
    const dl = await dlPromise;
    if (dl) {
      const fname = dl.suggestedFilename();
      const dest = path.join(out, 'download-ours-' + fname);
      await dl.saveAs(dest);
      console.log('OURS DOWNLOAD file=' + fname + ' size=' + fs.statSync(dest).size);
    } else {
      console.log('OURS DOWNLOAD none via download event; checking blob links');
      const hrefs = await app.locator('[data-downloads] a').evaluateAll((els) => els.map((e) => e.getAttribute('href') || '').map((h) => h.slice(0, 30))).catch(() => []);
      console.log('OURS dl hrefs=' + JSON.stringify(hrefs));
    }
    console.log('APP status after=' + ((await app.locator('[data-status]').first().textContent().catch(() => '')) || '').trim().slice(0, 300));

    // reset / add-more controls
    const resetCount = await app.locator('[data-reset]').count();
    console.log('APP reset controls=' + resetCount);
    const moreCount = await app.locator('[data-add-more], [data-choose]').count();
    console.log('APP addmore/choose controls=' + moreCount);
  } catch (e) { console.log('APP ERR ' + e.message); }

  // 3. Empty case: text-only PDF
  const app2 = await ctx.newPage();
  try {
    await app2.goto('http://127.0.0.1:4321/app/extract-pdf-images/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await app2.waitForTimeout(1200);
    await app2.locator('input[type="file"]').first().setInputFiles(emptyFixture);
    await app2.waitForTimeout(2500);
    const runBtn2 = app2.locator('[data-run]').first();
    await runBtn2.click().catch((e) => console.log('run2 click err ' + e.message));
    await app2.waitForTimeout(3000);
    await shot(app2, '05-ours-app-empty-case.png');
    console.log('EMPTY status=' + ((await app2.locator('[data-status]').first().textContent().catch(() => '')) || '').trim().slice(0, 300));
    console.log('EMPTY error visible=' + ((await app2.locator('[data-error]').first().textContent().catch(() => 'none')) || '').trim().slice(0, 300));
    const bodyText = await app2.locator('main').first().textContent().catch(() => '');
    const m = (bodyText || '').match(/No supported JPEG[^.]*\./);
    console.log('EMPTY message match=' + (m ? m[0] : 'none'));
  } catch (e) { console.log('EMPTY ERR ' + e.message); }

  // 4. Competitor: Smallpdf pdf-to-jpg
  const comp = await ctx.newPage();
  try {
    await comp.goto('https://smallpdf.com/pdf-to-jpg', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await comp.waitForTimeout(3000);
    await shot(comp, '06-competitor-landing.png');
    console.log('COMP TITLE: ' + await comp.title());
    console.log('COMP URL: ' + comp.url());
    const cButtons = await comp.locator('button').allTextContents().catch(() => []);
    console.log('COMP buttons sample=' + JSON.stringify(cButtons.map((b) => b.trim()).filter(Boolean).slice(0, 25)));
    const cInputs = await comp.locator('input[type="file"]').count();
    console.log('COMP file inputs=' + cInputs);
    const cHeadings = await comp.locator('h1, h2').allTextContents().catch(() => []);
    console.log('COMP headings=' + JSON.stringify(cHeadings.map((h) => h.trim()).filter(Boolean).slice(0, 10)));
    // attempt guest upload of the same fixture
    if (cInputs > 0) {
      try {
        await comp.locator('input[type="file"]').first().setInputFiles(fixture, { timeout: 10000 });
        await comp.waitForTimeout(6000);
        await shot(comp, '07-competitor-after-upload.png');
        console.log('COMP URL after upload: ' + comp.url());
        const cButtons2 = await comp.locator('button').allTextContents().catch(() => []);
        console.log('COMP buttons after upload=' + JSON.stringify(cButtons2.map((b) => b.trim()).filter(Boolean).slice(0, 30)));
      } catch (e) { console.log('COMP UPLOAD ERR ' + e.message); }
    } else {
      console.log('COMP UPLOAD skipped: no file input found');
    }
  } catch (e) { console.log('COMP ERR ' + e.message); }

  await browser.close();
  console.log('DONE shots=' + JSON.stringify(log));
})().catch((e) => { console.error('FATAL ' + e.message); process.exit(1); });
