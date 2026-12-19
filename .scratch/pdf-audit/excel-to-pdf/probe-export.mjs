// Convert once, then exercise the Download options and Export As menu items.
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const ROOT = new URL('./', import.meta.url).pathname;
await mkdir(`${ROOT}downloads`, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
page.setDefaultTimeout(60000);
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/LOK|warn:|i18nlangtag|OpenSSL|fontconfig|Unipoll/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
await page.locator('input[type=file]').setInputFiles({ name: 'budget.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/budget.xlsx') });
await page.waitForSelector('[data-generic-workspace]:not([hidden])');
await page.locator('[data-run]').click();
await page.getByRole('link', { name: /Download PDF budget\.pdf/ }).waitFor({ timeout: 240000 });

// Download options -> Download PDF menu item
await page.getByRole('button', { name: /Download options/ }).click();
const [dl1] = await Promise.all([
  page.waitForEvent('download', { timeout: 30000 }),
  page.getByRole('menuitem', { name: 'Download PDF', exact: true }).click(),
]);
await dl1.saveAs(`${ROOT}downloads/menu-download.pdf`);
console.log('menu Download PDF:', dl1.suggestedFilename());

// Export As -> Image (.png)
await page.getByRole('button', { name: 'Export As', exact: true }).click();
const [dl2] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.getByRole('menuitem', { name: 'Image (.png)', exact: true }).click(),
]);
await dl2.saveAs(`${ROOT}downloads/export-result.png`);
console.log('export Image (.png):', dl2.suggestedFilename());

// Export As -> Image (.jpg)
await page.getByRole('button', { name: 'Export As', exact: true }).click();
const [dl3] = await Promise.all([
  page.waitForEvent('download', { timeout: 60000 }),
  page.getByRole('menuitem', { name: 'Image (.jpg)', exact: true }).click(),
]);
await dl3.saveAs(`${ROOT}downloads/export-result.jpg`);
console.log('export Image (.jpg):', dl3.suggestedFilename());
const png = await readFile(`${ROOT}downloads/export-result.png`);
console.log('png bytes', png.length, 'signature', png.subarray(0, 8).toString('hex'));
console.log('errors:', errors.slice(0, 5));
await browser.close();
