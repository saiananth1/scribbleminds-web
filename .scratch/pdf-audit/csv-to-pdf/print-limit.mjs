import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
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
const rows = ['id,name,note'];
for (let i = 0; i < 3000; i++) rows.push(`${i},Person ${i},Note ${i}`);
await writeFile(`${scratch}/fixtures/sixty-pages.csv`, rows.join('\n'));
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
await (await picker).setFiles({ name: 'sixty-pages.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
await page.locator('a[download$=".pdf"]').first().waitFor({ state: 'visible', timeout: 120000 });
const sizeText = await page.evaluate(() => document.querySelector('main')?.innerText.match(/PDF ready[^\n]*\n[^\n]*/)?.[0]);
console.log('result:', sizeText);
await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
const caret = page.locator('main button', { hasText: '▾' }).first();
await caret.click();
await page.waitForTimeout(200);
const printBtn = page.getByRole('menuitem', { name: /Print/ });
console.log('print item visible:', await printBtn.isVisible().catch(() => false));
await printBtn.click();
await page.waitForTimeout(4000);
console.log('printed count:', await page.evaluate(() => window.__printed));
console.log('main text after print:', JSON.stringify((await page.evaluate(() => document.querySelector('main')?.innerText))?.split('\n').filter(Boolean).slice(-25)));
console.log('errors:', JSON.stringify(errors));
// export jpg
const exportAs = page.getByRole('button', { name: 'Export As', exact: true });
if (await exportAs.isVisible().catch(() => false)) {
  await exportAs.click();
  const jpg = page.getByRole('menuitem', { name: 'Image (.jpg)', exact: true });
  if (await jpg.isVisible().catch(() => false)) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), jpg.click()]);
    console.log('jpg download:', dl ? dl.suggestedFilename() : 'none');
    if (dl) await dl.saveAs(`${scratch}/downloads/export-test.jpg`);
  } else console.log('jpg item not visible');
}
await context.close();
await browser.close();
