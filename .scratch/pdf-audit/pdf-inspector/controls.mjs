import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));

await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'twelve-pages.pdf'));
await page.waitForSelector('button.wb-run-btn:visible');
await page.waitForSelector('[data-wb-preview] canvas', { timeout: 15000 });

const zoomLabel = () => page.locator('[data-zoom-label]').innerText();
const canvasW = () => page.locator('[data-wb-preview] canvas').first().evaluate(el => el.width);
console.log('initial zoom:', await zoomLabel(), 'canvas width:', await canvasW());
await page.locator('[data-zoom-in]').click(); await page.waitForTimeout(300);
console.log('after +:', await zoomLabel(), 'canvas width:', await canvasW());
await page.locator('[data-zoom-out]').click(); await page.waitForTimeout(300);
console.log('after −:', await zoomLabel(), 'canvas width:', await canvasW());
await page.locator('[data-zoom-fit]').click(); await page.waitForTimeout(300);
console.log('after Fit:', await zoomLabel(), 'canvas width:', await canvasW());

await page.locator('button.wb-run-btn').click();
await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'));
const meta1 = await page.locator('[data-wb-meta]').innerText();
await page.locator('button.wb-run-btn').click();
await page.waitForTimeout(1000);
const meta2 = await page.locator('[data-wb-meta]').innerText();
const tables = await page.locator('[data-wb-output] table').count();
console.log('run twice meta:', JSON.stringify([meta1, meta2]), 'tables in output:', tables);

// upload again
await page.locator('[data-upload-again]').click();
await page.waitForTimeout(800);
console.log('after upload-again: input=', JSON.stringify(await page.locator('#wb-pdf-inspector-file').evaluate(el => el.value)),
  'stage=', await page.locator('form.wb-form').getAttribute('data-wb-stage'),
  'runVisible=', await page.locator('button.wb-run-btn:visible').count(),
  'output=', JSON.stringify((await page.locator('[data-wb-output]').innerText()).slice(0, 60)));

// app reset
const reset = page.locator('button.app-reset-btn:visible');
console.log('reset visible:', await reset.count());
if (await reset.count()) { await reset.first().click(); await page.waitForTimeout(500); }

// inspect unprotected, then protected, in same session (state carry-over)
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'simple-3p.pdf'));
await page.waitForSelector('button.wb-run-btn:visible');
await page.locator('button.wb-run-btn').click();
await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'));
await page.locator('[data-upload-again]').click();
await page.waitForTimeout(500);
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'protected.pdf'));
await page.waitForSelector('button.wb-run-btn:visible');
await page.locator('button.wb-run-btn').click();
await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'));
console.log('protected rows:', (await page.locator('[data-wb-output]').innerText()).replace(/\n/g, ' | ').slice(0, 400));

await page.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/controls-desktop.png', fullPage: true });
console.log('errors:', JSON.stringify(errors));
await browser.close();
