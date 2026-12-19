import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/extract-pdf-pages';
const SHOTS = path.join(OUT, 'screenshots');
const DL = path.join(OUT, 'downloads');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
await page.goto(`${BASE}/app/extract-pdf-pages/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/sixty-pages.pdf`));
await page.locator('[data-status]').filter({ hasText: 'sixty-pages.pdf · 60 pages' }).waitFor({ timeout: 60000 });
await page.getByRole('button', { name: 'Select all', exact: true }).click();
await page.getByRole('radio', { name: /Separate PDF/ }).check();
await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
await page.locator('[data-downloads] a').nth(29).waitFor({ timeout: 180000 });
const links = await page.locator('[data-downloads] a').count();
const summary = await page.locator('[data-result-summary]').innerText();
const bodyText = await page.locator('body').innerText();
console.log(JSON.stringify({
  links,
  summary,
  hasOnlyFirst30: /Only the first 30/.test(bodyText),
  lastDownloadName: await page.locator('[data-downloads] a').last().getAttribute('aria-label'),
  status: await page.locator('[data-status]').innerText(),
}));
await page.locator('[data-results]').scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(SHOTS, 'sixty-separate-cap-1440.png') });
const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download all/ }).click()]);
const zipFile = path.join(DL, `sixty-separate-${zip.suggestedFilename()}`);
await zip.saveAs(zipFile);
console.log('zip:', zipFile);
await browser.close();
