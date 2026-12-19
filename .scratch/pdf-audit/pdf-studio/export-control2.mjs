// Exercise Export As image + Delete result controls directly.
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
const downloads = [];
page.on('download', (d) => downloads.push(d.suggestedFilename()));
await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
await page.locator('input[data-wb-file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.waitForTimeout(800);
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]'), null, { timeout: 20000 });
await page.getByRole('button', { name: /Export As/ }).first().click();
await page.waitForTimeout(400);
const clicked = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Image (.png)');
  if (b) { b.click(); return true; }
  return false;
});
await page.waitForTimeout(6000);
console.log('png clicked:', clicked, 'downloads:', downloads, 'error:', JSON.stringify(await page.locator('[data-wb-error]').innerText().catch(() => '')));
await page.getByRole('button', { name: 'Delete result' }).click();
await page.waitForTimeout(400);
console.log('after delete: download count', await page.locator('[data-wb-actions] a[download]').count(), 'meta', JSON.stringify(await page.locator('[data-wb-meta]').innerText().catch(() => '')));
console.log('logs:', logs);
await browser.close();
