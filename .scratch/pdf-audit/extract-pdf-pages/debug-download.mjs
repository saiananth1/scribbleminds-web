import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('download', (d) => console.log('download event:', d.suggestedFilename()));
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
page.on('pageerror', (e) => console.log('pageerror:', String(e)));

await page.goto(`${BASE}/app/extract-pdf-pages/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/sixty-pages.pdf`));
await page.locator('[data-status]').filter({ hasText: 'sixty-pages.pdf · 60 pages' }).waitFor({ timeout: 60000 });
await page.getByRole('button', { name: 'Select all', exact: true }).click();
await page.getByRole('radio', { name: /Separate PDF/ }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').nth(29).waitFor({ timeout: 180000 });
const links = page.locator('[data-downloads] a');
console.log('links:', await links.count());
for (const i of [0, 1, 2]) {
  const href = await links.nth(i).getAttribute('href');
  const downloadAttr = await links.nth(i).getAttribute('download');
  console.log(i, 'href', href?.slice(0, 40), 'download', downloadAttr);
  try {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), links.nth(i).click()]);
    console.log(i, 'OK', d.suggestedFilename());
  } catch (e) {
    console.log(i, 'FAILED', e.message.split('\n')[0]);
    console.log('url now:', page.url());
  }
}
await browser.close();
