// Inspect and exercise the result-chrome controls (Export As image, print, reset).
import { chromium } from 'playwright';
import path from 'node:path';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 300)}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${String(e).slice(0, 300)}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url().slice(0, 160)} ${r.failure()?.errorText ?? ''}`));
const downloads = [];
page.on('download', (d) => downloads.push(d.suggestedFilename()));
await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
await page.locator('input[data-wb-file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.waitForTimeout(800);
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]'), null, { timeout: 20000 });
await page.waitForTimeout(400);

const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetWidth || b.offsetHeight).map((b) => ({ text: b.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), aria: b.getAttribute('aria-label'), title: b.title, cls: b.className.split(' ').slice(0, 3).join('.'), inActions: Boolean(b.closest('[data-wb-actions]')) })));
console.log(JSON.stringify(buttons, null, 1));

const exportBtn = page.getByRole('button', { name: /Export As/ }).first();
await exportBtn.click();
await page.waitForTimeout(300);
const items = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Image \(\.(jpg|png)\)/.test(b.textContent)).map((b) => b.textContent.trim()));
console.log('menu items:', items);
const png = page.getByRole('button', { name: 'Image (.png)' }).first();
if (await png.count()) {
  await png.click();
  await page.waitForTimeout(4000);
  const err = await page.locator('[data-wb-error]').innerText().catch(() => '');
  console.log('after png export: error=', JSON.stringify(err), 'downloads=', downloads);
}
await page.screenshot({ path: path.join(ROOT, '.scratch/pdf-audit/pdf-studio/secondary-after-export.png'), fullPage: true });
console.log('logs:', logs);
await browser.close();
