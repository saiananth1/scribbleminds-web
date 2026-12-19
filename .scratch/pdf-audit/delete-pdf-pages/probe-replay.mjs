import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const dump = async (label) => {
  const s = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-list] li').length,
    status: document.querySelector('[data-status]')?.textContent,
    error: document.querySelector('[data-error]')?.textContent,
    resultsHidden: document.querySelector('[data-results]')?.hidden,
    checked: document.querySelectorAll('input[type=checkbox]:checked').length,
    exportRowHidden: document.querySelector('.editor-secondary-row')?.hidden,
  }));
  console.log(label, JSON.stringify(s));
};
await page.goto('http://127.0.0.1:4321/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
const chooserPromise = page.waitForEvent('filechooser');
await page.locator('[data-choose]').click();
(await chooserPromise).setFiles(`${CORPUS}/twelve-pages.pdf`);
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await dump('loaded via chooser');
await page.getByRole('button', { name: 'Preview page 1', exact: true }).click();
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.getByRole('button', { name: 'Fit width' }).click();
await page.getByRole('button', { name: 'Preview page 5', exact: true }).click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Close preview' }).click();
await dump('after preview');
await page.locator('[data-select-all]').click();
await page.locator('[data-select-none]').click();
await dump('after select all/none');
const chooser2Promise = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Upload again' }).click();
const chooser2 = await chooser2Promise;
await chooser2.setFiles(`${CORPUS}/one-page.pdf`);
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await dump('after upload again');
await page.getByRole('button', { name: 'Reset tool' }).click();
await dump('after reset');
await page.locator('input[type=file]').setInputFiles(`${CORPUS}/twelve-pages.pdf`);
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await dump('after reupload twelve');
await page.locator('input[aria-label="Select page 3"]').check();
await page.locator('[data-run]').click();
await page.waitForTimeout(3000);
await dump('after run');
console.log('export count', await page.getByRole('button', { name: 'Export As' }).count());
await browser.close();
