import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const out = '.scratch/workflow-audits/gif-to-avif';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const log = (...a) => console.log(...a);

async function shot(name) {
  await page.screenshot({ path: path.join(out, name) });
  log('SHOT', name);
}

// ---- OUR PUBLIC PAGE ----
await page.goto('http://127.0.0.1:4321/image-tools/gif-to-avif/', { waitUntil: 'networkidle' });
log('PUBLIC TITLE:', await page.title());
await shot('ours-01-public-landing.png');

// ---- OUR APP PAGE ----
await page.goto('http://127.0.0.1:4321/app/gif-to-avif/', { waitUntil: 'networkidle' });
log('APP TITLE:', await page.title());
await shot('ours-02-app-landing.png');

// controls inventory
const buttons = await page.$$eval('button', els => els.map(e => (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80)).filter(Boolean));
log('BUTTONS:', JSON.stringify(buttons));
const inputs = await page.$$eval('input,select', els => els.map(e => `${e.tagName.toLowerCase()}[type=${e.type || '-'} name=${e.name || e.id || '-'}]`));
log('INPUTS:', JSON.stringify(inputs));

// ---- UPLOAD rgba.gif (transparency fixture) ----
const fileInput = page.locator('input[type="file"]').first();
await fileInput.setInputFiles('tests/fixtures/image-tools/rgba.gif');
await page.waitForTimeout(2500);
await shot('ours-03-after-upload.png');
const bodyText1 = (await page.textContent('body')).replace(/\s+/g, ' ');
log('AFTER-UPLOAD SNIPPET:', bodyText1.slice(0, 600));

// ---- CONVERT ----
const convertBtn = page.getByRole('button', { name: /convert gif to avif/i }).first();
log('CONVERT BTN VISIBLE:', await convertBtn.count());
if (await convertBtn.count()) {
  await convertBtn.click();
  // processing state
  await page.waitForTimeout(1500);
  await shot('ours-04-processing.png');
  try {
    await page.waitForSelector('a[download], a[href^="blob:"]', { timeout: 60000 });
    log('RESULT LINK APPEARED');
  } catch { log('NO RESULT LINK within 60s'); }
  await shot('ours-05-result.png');
  const bodyText2 = (await page.textContent('body')).replace(/\s+/g, ' ');
  log('RESULT SNIPPET:', bodyText2.slice(0, 900));

  // download
  const dl = page.locator('a[download], a[href^="blob:"]').first();
  if (await dl.count()) {
    const href = await dl.getAttribute('href');
    const dlAttr = await dl.getAttribute('download');
    const txt = (await dl.textContent()).trim().replace(/\s+/g, ' ');
    log('DOWNLOAD LINK text=', JSON.stringify(txt), 'download=', JSON.stringify(dlAttr), 'href-prefix=', (href || '').slice(0, 30));
    try {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        dl.click(),
      ]);
      const p = await download.path();
      const suggested = download.suggestedFilename();
      const buf = fs.readFileSync(p);
      fs.copyFileSync(p, path.join(out, 'ours-download-' + suggested));
      log('DOWNLOADED:', suggested, 'bytes=', buf.length, 'magic=', buf.subarray(0, 12).toString('hex'));
    } catch (e) { log('DOWNLOAD FAILED:', String(e).slice(0, 200)); }
  }
}

// ---- EDGE CASE: motion.gif (animation) ----
await page.goto('http://127.0.0.1:4321/app/gif-to-avif/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').first().setInputFiles('tests/fixtures/image-tools/motion.gif');
await page.waitForTimeout(2000);
await shot('ours-06-motion-upload.png');
const cb = page.getByRole('button', { name: /convert gif to avif/i }).first();
if (await cb.count()) {
  await cb.click();
  try {
    await page.waitForSelector('a[download], a[href^="blob:"]', { timeout: 60000 });
    log('MOTION RESULT LINK APPEARED');
  } catch { log('MOTION: no result link within 60s'); }
  await shot('ours-07-motion-result.png');
  const d2 = page.locator('a[download], a[href^="blob:"]').first();
  if (await d2.count()) {
    try {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), d2.click()]);
      const p = await download.path();
      const buf = fs.readFileSync(p);
      fs.copyFileSync(p, path.join(out, 'ours-motion-download-' + download.suggestedFilename()));
      log('MOTION DOWNLOADED:', download.suggestedFilename(), 'bytes=', buf.length);
    } catch (e) { log('MOTION DOWNLOAD FAILED:', String(e).slice(0, 200)); }
  }
  const t = (await page.textContent('body')).replace(/\s+/g, ' ');
  const i = t.search(/first displayed frame|animation|still/i);
  log('MOTION PAGE NOTE:', i >= 0 ? t.slice(Math.max(0, i - 120), i + 250) : t.slice(0, 400));
}

// ---- EDGE CASE 2: invalid file ----
await page.goto('http://127.0.0.1:4321/app/gif-to-avif/', { waitUntil: 'networkidle' });
fs.writeFileSync(path.join(out, 'not-an-image.txt'), 'hello, this is not an image');
await page.locator('input[type="file"]').first().setInputFiles(path.join(out, 'not-an-image.txt'));
await page.waitForTimeout(2000);
await shot('ours-08-invalid.png');
log('INVALID SNIPPET:', ((await page.textContent('body')).replace(/\s+/g, ' ')).slice(0, 400));

await browser.close();
log('DONE-OURS');
