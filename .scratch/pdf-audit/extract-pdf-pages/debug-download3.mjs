import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const DL = '.scratch/pdf-audit/extract-pdf-pages/downloads';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('download', (d) => console.log('download event:', d.suggestedFilename()));
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });

await page.goto(`${BASE}/app/extract-pdf-pages/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/simple-3p.pdf`));
await page.locator('[data-status]').filter({ hasText: 'simple-3p.pdf · 3 pages' }).waitFor({ timeout: 60000 });
await page.getByRole('button', { name: 'Select all', exact: true }).click();
await page.getByRole('radio', { name: /Separate PDF/ }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').nth(2).waitFor({ timeout: 60000 });
const links = page.locator('[data-downloads] a');
for (let i = 0; i < 14; i++) {
  try {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), links.nth(0).click()]);
    const file = path.join(DL, `debug-many-${i}-${d.suggestedFilename()}`);
    await d.saveAs(file);
    console.log(i, 'OK saved', file, fs.statSync(file).size);
  } catch (e) {
    console.log(i, 'FAILED', e.message.split('\n')[0]);
  }
}
await browser.close();
