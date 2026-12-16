import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const out = '.scratch/workflow-audits/gif-to-avif';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const log = (...a) => console.log(...a);
const visibleText = () => page.evaluate(() => {
  const app = document.getElementById('app');
  return (app ? app.innerText : document.body.innerText).replace(/\s+/g, ' ');
});

await page.goto('https://cloudconvert.com/gif-to-avif', { waitUntil: 'networkidle', timeout: 45000 }).catch(e => log('GOTO:', String(e).slice(0,150)));
await page.locator('input[type="file"]').first().setInputFiles('tests/fixtures/image-tools/rgba.gif');
await page.waitForTimeout(3000);
log('QUEUE:', (await visibleText()).slice(0, 900));
await page.screenshot({ path: path.join(out, 'cc-02-after-upload.png') });

// Options
const clickedOpt = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('#app button')];
  const b = btns.find(x => x.textContent.trim() === 'Options');
  if (b) { b.click(); return true; } return false;
});
log('OPTIONS CLICKED:', clickedOpt);
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(out, 'cc-03-options.png') });
log('OPTIONS PANEL:', (await visibleText()).slice(0, 1800));
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

// Convert
const clickedConv = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('#app button')];
  const b = btns.find(x => x.textContent.trim() === 'Convert');
  if (b) { b.click(); return true; } return false;
});
log('CONVERT CLICKED:', clickedConv);
await page.waitForTimeout(5000);
await page.screenshot({ path: path.join(out, 'cc-04-processing.png') });
log('PROCESSING:', (await visibleText()).slice(0, 900));

// wait for download
const found = await page.waitForFunction(() => {
  const els = [...document.querySelectorAll('#app a, #app button')];
  return els.find(e => /download/i.test(e.textContent || ''));
}, { timeout: 90000 }).then(() => true).catch(() => false);
log('DOWNLOAD FOUND:', found);
await page.waitForTimeout(2000);
await page.screenshot({ path: path.join(out, 'cc-05-result.png') });
log('RESULT:', (await visibleText()).slice(0, 1500));

if (found) {
  const info = await page.evaluate(() => {
    const els = [...document.querySelectorAll('#app a, #app button')];
    const e = els.find(x => /download/i.test(x.textContent || ''));
    return e ? { tag: e.tagName, text: e.textContent.trim().slice(0, 80), href: (e.getAttribute('href') || '').slice(0, 120) } : null;
  });
  log('DL INFO:', JSON.stringify(info));
  try {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 25000 }),
      page.evaluate(() => {
        const els = [...document.querySelectorAll('#app a, #app button')];
        els.find(x => /download/i.test(x.textContent || '')).click();
      }),
    ]);
    const p = await download.path();
    const buf = fs.readFileSync(p);
    fs.copyFileSync(p, path.join(out, 'cc-download-' + download.suggestedFilename()));
    log('CC DOWNLOADED:', download.suggestedFilename(), 'bytes=', buf.length, 'magic=', buf.subarray(0, 16).toString('hex'));
  } catch (e) { log('CC DOWNLOAD OUTCOME:', String(e).slice(0, 400)); }
}
await browser.close();
log('DONE-CC3');
