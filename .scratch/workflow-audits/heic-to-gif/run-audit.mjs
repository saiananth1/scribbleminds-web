import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/heic-to-gif';
fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => {
  const p = path.join(OUT, name);
  await page.screenshot({ path: p });
  console.log('SHOT', name);
};
const saveHtml = (name, html) => {
  fs.writeFileSync(path.join(OUT, name), html);
  console.log('HTML', name, html.length);
};

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const log = (m) => console.log(m);
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/still.heic';

try {
  // ---------- OUR PUBLIC PAGE ----------
  const ctx1 = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const page = await ctx1.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:4321/image-tools/heic-to-gif/', { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(1500);
  log('PUBLIC title: ' + await page.title());
  await shot(page, 'ours-01-landing.png');
  saveHtml('ours-public-html.html', await page.content());

  const fileInput = page.locator('input[data-file]').first();
  log('file accept: ' + (await fileInput.getAttribute('accept')));
  await fileInput.setInputFiles(FIX);
  await page.waitForTimeout(1200);
  const status1 = await page.locator('[data-status]').first().textContent().catch(() => '(no status)');
  log('STATUS after upload: ' + JSON.stringify((status1 || '').trim()));
  const runBtn = page.locator('form[data-browser-tool] [data-run]').first();
  log('run disabled after upload: ' + (await runBtn.isDisabled().catch(() => 'unknown')));
  log('run label: ' + JSON.stringify(((await runBtn.textContent().catch(() => '')) || '').trim()));
  await shot(page, 'ours-02-uploaded.png');

  await runBtn.click({ timeout: 10000 }).catch((e) => log('RUN CLICK FAILED: ' + String(e).slice(0, 300)));
  await page.waitForTimeout(700);
  const statusMid = await page.locator('[data-status]').first().textContent().catch(() => '');
  log('STATUS mid-run: ' + JSON.stringify((statusMid || '').trim()));
  await shot(page, 'ours-03-processing.png');
  try {
    await page.waitForSelector('[data-results]:not([hidden])', { timeout: 90000 });
    log('RESULT visible: yes');
  } catch { log('RESULT visible: NO (timeout)'); }
  const errText = await page.locator('[data-error]').first().textContent().catch(() => '');
  log('ERROR text: ' + JSON.stringify((errText || '').trim()));
  const resultText = await page.locator('[data-results]').first().textContent().catch(() => '');
  log('RESULT text: ' + JSON.stringify((resultText || '').trim().slice(0, 600)));
  await shot(page, 'ours-04-result.png');

  const dlLink = page.locator('[data-results] a[download], [data-results] a[href^="blob:"]').first();
  const dlCount = await page.locator('[data-results] a').count();
  log('result anchors: ' + dlCount);
  if (dlCount > 0) {
    for (let i = 0; i < dlCount; i++) {
      const a = page.locator('[data-results] a').nth(i);
      log(`anchor${i}: text=${JSON.stringify(((await a.textContent().catch(() => '')) || '').trim())} download=${await a.getAttribute('download').catch(() => null)} href0=${((await a.getAttribute('href').catch(() => '')) || '').slice(0, 40)}`);
    }
    try {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }),
        dlLink.click({ timeout: 10000 }),
      ]);
      const fname = download.suggestedFilename();
      const dest = path.join(OUT, 'ours-download-' + fname);
      await download.saveAs(dest);
      const buf = fs.readFileSync(dest);
      log(`DOWNLOAD ok: ${fname} ${buf.length} bytes head=${buf.subarray(0, 12).toString('latin1').replace(/[^ -~]/g, '.')}`);
    } catch (e) { log('DOWNLOAD FAILED: ' + String(e).slice(0, 300)); }
  }
  log('upload-again visible: ' + (await page.locator('[data-upload-again]').first().isVisible().catch(() => false)));
  log('clear visible: ' + (await page.locator('[data-clear]').first().isVisible().catch(() => false)));
  log('pageerrors: ' + JSON.stringify(errors));
  await ctx1.close();

  // ---------- OUR APP PAGE (edge case: mislabeled file) ----------
  const ctx2 = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const app = await ctx2.newPage();
  await app.goto('http://127.0.0.1:4321/app/heic-to-gif/', { waitUntil: 'load', timeout: 30000 });
  await app.waitForTimeout(1200);
  await shot(app, 'app-01-landing.png');
  saveHtml('ours-app-html.html', await app.content());
  // Edge: PNG bytes with .heic name -> worker identify() says png != heic -> invalid
  const pngBytes = fs.readFileSync('/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/scene.png');
  await app.locator('input[data-file]').first().setInputFiles({ name: 'fake.heic', mimeType: 'image/heic', buffer: pngBytes });
  await app.waitForTimeout(1500);
  const appRunEdge = app.locator('form[data-browser-tool] [data-run]').first();
  log('APP edge run disabled: ' + (await appRunEdge.isDisabled().catch(() => 'unknown')));
  await appRunEdge.click({ timeout: 10000 }).catch((e) => log('APP EDGE RUN CLICK FAILED: ' + String(e).slice(0, 200)));
  await app.waitForTimeout(4000);
  const appErr = await app.locator('[role="alert"], [data-error]').first().textContent().catch(() => '');
  log('APP edge(fake.heic=png bytes) error: ' + JSON.stringify((appErr || '').trim().slice(0, 300)));
  await shot(app, 'app-02-wrong-format.png');

  // App page happy path with still.heic
  await app.locator('input[data-file]').first().setInputFiles(FIX);
  await app.waitForTimeout(1000);
  const appRun = app.locator('form[data-browser-tool] [data-run]').first();
  log('APP run disabled after heic upload: ' + (await appRun.isDisabled().catch(() => 'unknown')));
  await appRun.click({ timeout: 10000 }).catch((e) => log('APP RUN CLICK FAILED: ' + String(e).slice(0, 300)));
  try {
    await app.waitForSelector('[data-results]:not([hidden])', { timeout: 90000 });
    log('APP RESULT visible: yes');
  } catch { log('APP RESULT visible: NO'); }
  const appResult = await app.locator('[data-results]').first().textContent().catch(() => '');
  log('APP RESULT text: ' + JSON.stringify((appResult || '').trim().slice(0, 400)));
  await shot(app, 'app-03-result.png');
  await ctx2.close();

  // ---------- COMPETITOR ----------
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const cc = await ctx3.newPage();
  await cc.goto('https://cloudconvert.com/heic-to-gif', { waitUntil: 'load', timeout: 45000 });
  await cc.waitForTimeout(2500);
  log('CC title: ' + await cc.title());
  log('CC url: ' + cc.url());
  await shot(cc, 'cc-01-landing.png');
  saveHtml('competitor-landing-html.html', await cc.content());
  const ccInputs = await cc.locator('input[type="file"]').count();
  log('CC file inputs: ' + ccInputs);
  const ccButtons = await cc.getByRole('button').allTextContents().catch(() => []);
  log('CC buttons: ' + JSON.stringify(ccButtons.map((t) => t.trim()).filter(Boolean).slice(0, 20)));
  if (ccInputs > 0) {
    await cc.locator('input[type="file"]').first().setInputFiles(FIX).catch((e) => log('CC UPLOAD FAILED: ' + String(e).slice(0, 300)));
    await cc.waitForTimeout(5000);
    log('CC url after upload: ' + cc.url());
    await shot(cc, 'cc-02-after-upload.png');
    const ccBody = (await cc.locator('body').first().textContent().catch(() => '') || '').replace(/\s+/g, ' ');
    log('CC body after upload (first 1000): ' + ccBody.slice(0, 1000));
    // Try Convert if visible
    const ccConvert = cc.getByRole('button', { name: /convert/i }).first();
    log('CC convert visible: ' + (await ccConvert.isVisible().catch(() => false)));
    if (await ccConvert.isVisible().catch(() => false)) {
      await ccConvert.click({ timeout: 10000 }).catch((e) => log('CC CONVERT CLICK FAILED: ' + String(e).slice(0, 200)));
      await cc.waitForTimeout(8000);
      await shot(cc, 'cc-03-after-convert.png');
      const ccBody2 = (await cc.locator('body').first().textContent().catch(() => '') || '').replace(/\s+/g, ' ');
      log('CC body after convert (first 1000): ' + ccBody2.slice(0, 1000));
    }
  }
  await ctx3.close();
} finally {
  await browser.close();
}
log('DONE');
