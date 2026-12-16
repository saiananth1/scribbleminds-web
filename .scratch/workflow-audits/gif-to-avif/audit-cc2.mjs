import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const out = '.scratch/workflow-audits/gif-to-avif';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const log = (...a) => console.log(...a);

await page.goto('https://cloudconvert.com/gif-to-avif', { waitUntil: 'networkidle', timeout: 45000 }).catch(e => log('GOTO:', String(e).slice(0,150)));
await page.locator('input[type="file"]').first().setInputFiles('tests/fixtures/image-tools/rgba.gif');
await page.waitForTimeout(3000);
await page.screenshot({ path: path.join(out, 'cc-02-after-upload.png') });
let t = ((await page.textContent('body')) || '').replace(/\s+/g, ' ');
log('QUEUE TEXT:', t.slice(0, 1500));

// Options popover
const optBtn = page.getByRole('button', { name: /^options$/i }).first();
if (await optBtn.count()) {
  await optBtn.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, 'cc-03-options.png') });
  const ot = ((await page.textContent('body')) || '').replace(/\s+/g, ' ');
  const i = ot.indexOf('ptions');
  log('OPTIONS TEXT:', ot.slice(Math.max(0, i - 200), i + 1500));
  await page.keyboard.press('Escape');
}

// Click Convert
const conv = page.getByRole('button', { name: /^convert$/i }).first();
log('CONVERT COUNT:', await conv.count());
if (await conv.count()) {
  await conv.click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(out, 'cc-04-processing.png') });
  t = ((await page.textContent('body')) || '').replace(/\s+/g, ' ');
  log('PROCESSING TEXT:', t.slice(0, 1200));
  // wait for a download link
  try {
    await page.waitForSelector('a:has-text("Download"), button:has-text("Download")', { timeout: 90000 });
    log('DOWNLOAD CONTROL APPEARED');
  } catch { log('NO DOWNLOAD CONTROL within 90s'); }
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(out, 'cc-05-result.png') });
  t = ((await page.textContent('body')) || '').replace(/\s+/g, ' ');
  log('RESULT TEXT:', t.slice(0, 2000));
  const dl = page.locator('a:has-text("Download"), button:has-text("Download")').first();
  if (await dl.count()) {
    log('DL TAG:', await dl.evaluate(e => e.tagName + ' href=' + (e.getAttribute('href') || '').slice(0, 120)));
    try {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), dl.click()]);
      const p = await download.path();
      const buf = fs.readFileSync(p);
      fs.copyFileSync(p, path.join(out, 'cc-download-' + download.suggestedFilename()));
      log('CC DOWNLOADED:', download.suggestedFilename(), 'bytes=', buf.length, 'magic=', buf.subarray(0, 12).toString('hex'));
    } catch (e) { log('CC DOWNLOAD OUTCOME:', String(e).slice(0, 300)); }
  }
}
await browser.close();
log('DONE-CC2');
