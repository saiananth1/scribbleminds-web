import path from 'node:path';
import { CORPUS, launch, newPage } from './helpers.mjs';

const browser = await launch();
const { context, page, logs } = await newPage(browser);
await page.goto('http://127.0.0.1:4361/app/pdf-to-webp/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('input[type=file][data-wb-file]', { state: 'attached' });
const waitIdle = () => page.waitForFunction(() => {
  const run = document.querySelector('[data-wb-run]');
  return run && !run.disabled;
}, null, { timeout: 60000 });
const waitDone = () => page.waitForFunction(() => {
  const run = document.querySelector('[data-wb-run]');
  const err = document.querySelector('[data-wb-error]');
  const meta = document.querySelector('[data-wb-meta]');
  return run && !run.disabled && ((err && !err.hidden && err.textContent.trim()) || (meta && !meta.hidden && meta.textContent.trim()));
}, null, { timeout: 120000 });

// 1) corrupt input -> error
await page.setInputFiles('input[type=file][data-wb-file]', path.join(CORPUS, 'corrupt.pdf'));
await waitIdle();
await page.click('[data-wb-run]');
await waitDone();
const corruptError = await page.locator('[data-wb-error]').innerText();
console.log('corrupt error:', JSON.stringify(corruptError.trim()));

// 2) recover with a valid file in the same session
await page.setInputFiles('input[type=file][data-wb-file]', path.join(CORPUS, 'one-page.pdf'));
await waitIdle();
await page.click('[data-wb-run]');
await waitDone();
const meta = await page.locator('[data-wb-meta]').innerText();
const links = await page.$$eval('[data-wb-actions] a[download]', (as) => as.map((a) => a.download));
console.log('recovery meta:', JSON.stringify(meta.trim()), 'links:', links, 'errorVisible:', await page.locator('[data-wb-error]').isVisible());
console.log('logs:', logs);
await page.screenshot({ path: '.scratch/pdf-audit/pdf-to-webp/recovery.png' });
await context.close();
await browser.close();
