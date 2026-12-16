import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const out = '.scratch/workflow-audits/gif-to-avif';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const log = (...a) => console.log(...a);

await page.goto('https://cloudconvert.com/gif-to-avif', { waitUntil: 'networkidle', timeout: 45000 }).catch(e => log('GOTO:', String(e).slice(0,150)));
log('URL:', page.url(), '| TITLE:', await page.title());
await page.screenshot({ path: path.join(out, 'cc-01-landing.png') });

// dump visible controls
const ctrls = await page.$$eval('button, a, input, select', els => els.slice(0, 60).map(e => {
  const t = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  return `${e.tagName.toLowerCase()}[type=${e.type || '-'}] ${JSON.stringify(t)}`;
}));
log('CONTROLS:\n' + ctrls.join('\n'));

// try upload via hidden file input
const fi = page.locator('input[type="file"]').first();
log('FILE INPUTS:', await page.locator('input[type="file"]').count());
if (await page.locator('input[type="file"]').count()) {
  await fi.setInputFiles('tests/fixtures/image-tools/rgba.gif');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(out, 'cc-02-after-upload.png') });
  log('AFTER UPLOAD URL:', page.url());
  const t = ((await page.textContent('body')) || '').replace(/\s+/g, ' ');
  log('AFTER-UPLOAD TEXT:', t.slice(0, 1200));
  // look for options/convert buttons
  const ctrls2 = await page.$$eval('button', els => els.map(e => (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean).slice(0, 30));
  log('BUTTONS NOW:', JSON.stringify(ctrls2));
}

await browser.close();
log('DONE-CC');
