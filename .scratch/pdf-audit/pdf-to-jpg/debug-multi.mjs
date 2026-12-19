import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('download', (d) => console.log('DOWNLOAD EVENT', d.suggestedFilename()));
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-run]') && !document.querySelector('[data-run]').disabled);
await page.locator('[data-run]').click();
await page.waitForFunction(() => document.querySelector('[data-results]')?.hidden === false, null, { timeout: 120000 });
const links = page.locator('[data-result-list] a[download]');
console.log('links', await links.count());
for (let i = 0; i < 12; i++) {
  const link = links.nth(i);
  console.log('clicking', i, await link.getAttribute('download'));
  try {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), link.click()]);
    console.log('got', dl.suggestedFilename());
    await dl.saveAs(`/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg/debug-${i}.jpg`);
  } catch (e) { console.log('FAILED', i, e.message.split('\n')[0]); }
}
const zipBtn = page.locator('.result-zip button');
console.log('zip visible', await page.locator('.result-zip').isVisible());
try {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), zipBtn.click()]);
  console.log('zip got', dl.suggestedFilename());
} catch (e) { console.log('ZIP FAILED', e.message.split('\n')[0]); }
await browser.close();
