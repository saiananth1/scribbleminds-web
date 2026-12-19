import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 250)}`); });

const meta = () => page.locator('[data-wb-meta]').innerText();
const err = () => page.locator('[data-wb-error]').innerText();
const links = () => page.locator('[data-wb-actions] a').count();

await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
await page.locator('select[name=parity]').waitFor({ state: 'visible' });

// run odd
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim());
console.log('run1 odd meta=', JSON.stringify(await meta()), 'links=', await links());

// switch parity and run again in the same session
await page.locator('select[name=parity]').selectOption('even');
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(1500);
console.log('run2 even meta=', JSON.stringify(await meta()), 'err=', JSON.stringify(await err()), 'links=', await links());
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a').first().click()]);
console.log('run2 download=', dl.suggestedFilename());

// error case then recovery: one-page even fails, switch to odd
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'one-page.pdf'));
await page.locator('select[name=parity]').waitFor({ state: 'visible' });
await page.locator('select[name=parity]').selectOption('even');
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-error]')?.textContent.trim());
console.log('one-page even err=', JSON.stringify(await err()), 'links=', await links(), 'meta=', JSON.stringify(await meta()));
await page.locator('select[name=parity]').selectOption('odd');
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(1500);
console.log('recovery odd meta=', JSON.stringify(await meta()), 'err=', JSON.stringify(await err()), 'links=', await links());

// double click run
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'twelve-pages.pdf'));
await page.locator('select[name=parity]').waitFor({ state: 'visible' });
let downloads = 0;
page.on('download', () => downloads++);
await page.locator('[data-wb-run]').dblclick().catch(() => {});
await page.waitForTimeout(2500);
console.log('dblclick meta=', JSON.stringify(await meta()), 'err=', JSON.stringify(await err()), 'links=', await links(), 'downloads=', downloads);

console.log('logs=', JSON.stringify(logs));
await browser.close();
