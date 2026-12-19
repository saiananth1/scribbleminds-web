import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

const zoom = async () => (await page.locator('main').innerText()).match(/\d+%/)?.[0];
const tableRows = async () => page.locator('main table tr').count();
const alerts = async () => (await page.locator('[role="alert"], .wb-error, [data-wb-error]').allInnerTexts()).filter(Boolean);

await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
console.log('run visible before upload:', await page.locator('[data-wb-run]').isVisible());

await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
await page.waitForTimeout(2000);
console.log('after upload zoom:', await zoom(), 'rows:', await tableRows());

await page.getByRole('button', { name: 'Zoom in' }).click();
console.log('after zoom in:', await zoom());
await page.getByRole('button', { name: 'Zoom in' }).click();
console.log('after zoom in x2:', await zoom());
await page.getByRole('button', { name: 'Zoom out' }).click();
console.log('after zoom out:', await zoom());
await page.getByRole('button', { name: 'Fit to width' }).click();
console.log('after fit:', await zoom());

await page.locator('[data-wb-run]').click();
await page.waitForTimeout(1200);
console.log('after re-run rows:', await tableRows(), 'alerts:', JSON.stringify(await alerts()));

await page.getByRole('button', { name: 'Upload again' }).click();
await page.waitForTimeout(600);
console.log('after upload again: tables:', await page.locator('main table').count(), 'fileInputVisible:', await page.locator('[data-wb-file]').isVisible(), 'runVisible:', await page.locator('[data-wb-run]').isVisible());

await page.locator('[data-wb-file]').setInputFiles(corpus + '/simple-3p.pdf');
await page.waitForTimeout(2000);
console.log('second file rows:', await tableRows(), 'first data row:', await page.locator('main table tr').nth(1).innerText());
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
