import { chromium } from 'playwright';
import fs from 'node:fs';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('download', (d) => console.log('DOWNLOAD EVENT', d.suggestedFilename()));
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForFunction(() => document.querySelector('[data-run]') && !document.querySelector('[data-run]').disabled);
await page.locator('[data-run]').click();
await page.waitForFunction(() => document.querySelector('[data-results]')?.hidden === false || document.querySelector('[data-error-summary][data-visible]'), null, { timeout: 120000 });
const links = page.locator('[data-result-list] a[download]');
console.log('links', await links.count());
for (let i = 0; i < await links.count(); i++) {
  console.log(i, await links.nth(i).getAttribute('download'), await links.nth(i).getAttribute('href'));
}
console.log('zip visible', await page.locator('.result-zip').isVisible());
console.log('status', await page.locator('[data-status]').textContent());
const link = links.first();
try {
  const dl = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), link.click()]);
  console.log('got', dl[0].suggestedFilename());
  await dl[0].saveAs('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg/debug.jpg');
} catch (e) { console.log('click failed', e.message); }
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg/debug.png', fullPage: true });
await browser.close();
