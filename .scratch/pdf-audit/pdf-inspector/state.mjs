import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));

const errText = () => page.locator('[data-wb-error]').evaluate(el => el.hasAttribute('hidden') ? '' : el.innerText.trim());
await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });

// invalid: corrupt then valid (does the error clear?)
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'corrupt.pdf'));
await page.waitForSelector('button.wb-run-btn:visible');
await page.locator('button.wb-run-btn').click();
await page.waitForTimeout(1200);
console.log('corrupt error:', JSON.stringify(await errText()));
console.log('corrupt table:', await page.locator('[data-wb-output] table').count(), 'meta:', JSON.stringify(await page.locator('[data-wb-meta]').innerText().catch(() => '')));
// invalid auto-runs? liveRun true -> scheduleRun on file selection. Check output before clicking.
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'simple-3p.pdf'));
await page.waitForTimeout(1500);
console.log('valid after corrupt error:', JSON.stringify(await errText()), 'table:', await page.locator('[data-wb-output] table').count(), 'pages:', await page.locator('[data-wb-output] td').nth(1).innerText().catch(() => ''));

// invalid pdf without clicking run: liveRun should surface error automatically
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'zero-byte.pdf'));
await page.waitForTimeout(1500);
console.log('zero-byte auto error:', JSON.stringify(await errText()), 'table:', await page.locator('[data-wb-output] table').count());

// protected then corrupt then protected again
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'protected.pdf'));
await page.waitForTimeout(1500);
console.log('protected auto:', (await page.locator('[data-wb-output]').innerText()).replace(/\n/g, ' | ').slice(0, 150), 'error:', JSON.stringify(await errText()));

// run with no file after upload-again (cancel picker)
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'one-page.pdf'));
await page.waitForTimeout(1000);
await page.locator('[data-upload-again]').click();
await page.waitForTimeout(400);
// file input is now empty; click run
const runVisible = await page.locator('button.wb-run-btn:visible').count();
console.log('run visible after upload-again:', runVisible);
if (runVisible) {
  await page.locator('button.wb-run-btn').click();
  await page.waitForTimeout(800);
  console.log('no-file error:', JSON.stringify(await errText()));
}
await page.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/no-file-error.png', fullPage: true });
console.log('errors:', JSON.stringify(errors));
await browser.close();
