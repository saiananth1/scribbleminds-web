import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'sixty-pages.csv', mimeType: 'text/csv', buffer: await readFile(`${scratch}/fixtures/sixty-pages.csv`) });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
await page.locator('a[download$=".pdf"]').first().waitFor({ state: 'visible', timeout: 120000 });
await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });

// standalone print icon
const printIcon = page.getByRole('button', { name: /Print result/ });
console.log('print icon visible:', await printIcon.isVisible().catch(() => false));
await printIcon.click();
await page.waitForTimeout(5000);
console.log('printed count:', await page.evaluate(() => window.__printed));
console.log('FULL MAIN after print icon:\n' + (await page.evaluate(() => document.querySelector('main')?.innerText)));
console.log('errors:', JSON.stringify(errors));

// jpg export in isolation
const exportAs = page.getByRole('button', { name: 'Export As', exact: true });
await exportAs.click();
await page.waitForTimeout(300);
console.log('menu items:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main [role=menuitem]')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()))));
const jpg = page.getByRole('menuitem', { name: 'Image (.jpg)', exact: true });
if (await jpg.isVisible().catch(() => false)) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), jpg.click()]);
  console.log('jpg download:', dl ? dl.suggestedFilename() : 'none');
  if (dl) await dl.saveAs(`${scratch}/downloads/export-test.jpg`);
} else console.log('jpg item not visible');
await context.close();
await browser.close();
