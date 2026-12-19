import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4321/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const dump = async (label) => {
  const s = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-list] li').length,
    status: document.querySelector('[data-status]')?.textContent,
    error: document.querySelector('[data-error]')?.textContent,
    resultsHidden: document.querySelector('[data-results]')?.hidden,
    runHidden: getComputedStyle(document.querySelector('[data-run]')).display,
    exportVisible: !!document.querySelector('.editor-secondary-row') && !document.querySelector('.editor-secondary-row').hidden,
    checked: document.querySelectorAll('input[type=checkbox]:checked').length,
  }));
  console.log(label, JSON.stringify(s));
};
await page.locator('input[type=file]').setInputFiles(`${CORPUS}/twelve-pages.pdf`);
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await page.locator('input[aria-label="Select page 3"]').check();
await page.locator('[data-run]').click();
await page.waitForFunction(() => { const r = document.querySelector('[data-results]'); return r && !r.hidden; }, null, { timeout: 60000 });
await dump('first run');
await page.getByRole('button', { name: 'Reset tool' }).click();
await dump('after reset');
await page.locator('input[type=file]').setInputFiles(`${CORPUS}/twelve-pages.pdf`);
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await dump('after reupload');
await page.locator('input[aria-label="Select page 3"]').check();
await page.locator('[data-run]').click();
await page.waitForTimeout(3000);
await dump('after second run');
console.log('Export As count', await page.getByRole('button', { name: 'Export As' }).count());
await browser.close();
