import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/heic-to-gif';
const shot = async (page, name) => {
  await page.screenshot({ path: path.join(OUT, name) });
  console.log('SHOT', name);
};
const log = (m) => console.log(m);
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/still.heic';

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const cc = await ctx.newPage();
  await cc.goto('https://cloudconvert.com/heic-to-gif', { waitUntil: 'load', timeout: 45000 });
  await cc.waitForTimeout(2500);
  await cc.locator('input[type="file"]').first().setInputFiles(FIX);
  await cc.waitForTimeout(3000);

  // Options panel
  const optBtn = cc.getByRole('button', { name: /options/i }).first();
  log('options visible: ' + (await optBtn.isVisible().catch(() => false)));
  if (await optBtn.isVisible().catch(() => false)) {
    await optBtn.click({ timeout: 8000 }).catch((e) => log('OPTIONS CLICK FAILED: ' + String(e).slice(0, 200)));
    await cc.waitForTimeout(1500);
    await shot(cc, 'cc-03-options.png');
    const optText = (await cc.locator('body').first().textContent().catch(() => '') || '').replace(/\s+/g, ' ');
    // print the options region: find labels near sliders/inputs
    const labels = await cc.locator('label').allTextContents().catch(() => []);
    log('OPTION LABELS: ' + JSON.stringify(labels.map((t) => t.trim()).filter(Boolean).slice(0, 40)));
    // close options (click again or Esc)
    await cc.keyboard.press('Escape').catch(() => {});
    await cc.waitForTimeout(800);
  }

  // Main convert button (bottom-right red one)
  const convertBtn = cc.locator('button:has-text("Convert")').last();
  log('main convert visible: ' + (await convertBtn.isVisible().catch(() => false)) + ' enabled: ' + (await convertBtn.isEnabled().catch(() => 'unknown')));
  await shot(cc, 'cc-04-before-convert.png');
  await convertBtn.click({ timeout: 10000 }).catch((e) => log('CONVERT CLICK FAILED: ' + String(e).slice(0, 300)));
  await cc.waitForTimeout(6000);
  await shot(cc, 'cc-05-converting.png');
  let body = (await cc.locator('body').first().textContent().catch(() => '') || '').replace(/\s+/g, ' ');
  log('CC body during convert (first 1200): ' + body.slice(0, 1200));
  // wait for a download link / finished state
  try {
    await cc.waitForSelector('a:has-text("Download")', { timeout: 60000 });
    log('CC DOWNLOAD LINK visible: yes');
  } catch { log('CC DOWNLOAD LINK: NO (timeout 60s)'); }
  body = (await cc.locator('body').first().textContent().catch(() => '') || '').replace(/\s+/g, ' ');
  log('CC body after wait (first 1500): ' + body.slice(0, 1500));
  await shot(cc, 'cc-06-result.png');
  // Try download
  const dl = cc.locator('a:has-text("Download")').first();
  if (await dl.isVisible().catch(() => false)) {
    try {
      const [download] = await Promise.all([
        cc.waitForEvent('download', { timeout: 30000 }),
        dl.click({ timeout: 10000 }),
      ]);
      const fname = download.suggestedFilename();
      const dest = path.join(OUT, 'cc-download-' + fname);
      await download.saveAs(dest);
      const buf = fs.readFileSync(dest);
      log(`CC DOWNLOAD ok: ${fname} ${buf.length} bytes head=${buf.subarray(0, 12).toString('latin1').replace(/[^ -~]/g, '.')}`);
    } catch (e) { log('CC DOWNLOAD FAILED: ' + String(e).slice(0, 400)); }
  }
  await ctx.close();
} finally {
  await browser.close();
}
log('DONE');
