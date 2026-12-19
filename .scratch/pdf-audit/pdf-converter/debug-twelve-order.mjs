import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-converter/debug-twelve';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('download', (d) => console.log('GOT DOWNLOAD EVENT', d.suggestedFilename()));

await page.goto('http://127.0.0.1:4361/app/pdf-converter/', { waitUntil: 'domcontentloaded' });
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose file' }).click();
await (await chooser).setFiles({ name: 'twelve-pages.pdf', mimeType: 'application/pdf', buffer: await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf') });
await page.waitForFunction(() => { const ws = document.querySelector('.converter-workspace'); return Boolean(ws && !ws.hidden); }, null, { timeout: 60000 });
await page.locator('button[data-format-field="pdf-output"][data-format-value="png"]').first().click();
await page.locator('button[type="submit"]').click();
await page.waitForFunction(() => { const r = document.querySelector('.results'); return Boolean(r && !r.hidden); }, null, { timeout: 240000 });

const link = page.locator('.results a[download]').nth(10);
const box = await link.boundingBox();
console.log('box', box);
const hit = await page.evaluate(({ x, y }) => {
  const el = document.elementFromPoint(x, y);
  return { tag: el?.tagName, text: el?.textContent?.slice(0, 60), href: el?.getAttribute?.('href')?.slice(0, 50), download: el?.getAttribute?.('download') };
}, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
console.log('elementFromPoint', hit);

console.log('--- first click link 10 (before others)');
try {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 12000 }), link.click()]);
  console.log('OK', dl.suggestedFilename());
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); }

console.log('--- click link 11');
try {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 12000 }), page.locator('.results a[download]').nth(11).click()]);
  console.log('OK', dl.suggestedFilename());
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); }

console.log('--- click link 10 again');
try {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 12000 }), link.click()]);
  console.log('OK', dl.suggestedFilename());
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); }

console.log('--- click link 10 force');
try {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 12000 }), link.click({ force: true })]);
  console.log('OK', dl.suggestedFilename());
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); }

// what does chrome do? listen for response/request on the blob
page.on('request', (r) => { if (r.url().startsWith('blob:')) console.log('REQ', r.url().slice(0, 70)); });
console.log('--- click link 10 with request logging');
try {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 12000 }), link.click()]);
  console.log('OK', dl.suggestedFilename());
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); }

await browser.close();
