import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-converter/debug-twelve';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('download', (d) => console.log('GOT DOWNLOAD EVENT', d.suggestedFilename()));

await page.goto('http://127.0.0.1:4361/app/pdf-converter/', { waitUntil: 'domcontentloaded' });
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose file' }).click();
await (await chooser).setFiles({ name: 'twelve-pages.pdf', mimeType: 'application/pdf', buffer: await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf') });
await page.waitForFunction(() => { const ws = document.querySelector('.converter-workspace'); return Boolean(ws && !ws.hidden); }, null, { timeout: 60000 });
await page.locator('button[data-format-field="pdf-output"][data-format-value="png"]').first().click();
await page.locator('button[type="submit"]').click();
await page.waitForFunction(() => { const r = document.querySelector('.results'); return Boolean(r && !r.hidden); }, null, { timeout: 240000 });

const info = await page.evaluate(() => [...document.querySelectorAll('.results a[download]')].map((a, i) => ({
  i, label: a.getAttribute('aria-label'), text: a.textContent, href: a.href.slice(0, 80), visible: !!(a.offsetWidth || a.offsetHeight), cls: a.className,
})));
console.log(JSON.stringify(info, null, 1));

for (let i = 0; i < info.length; i += 1) {
  console.log('clicking', i, info[i].label);
  try {
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.locator('.results a[download]').nth(i).click(),
    ]);
    const dest = path.join(OUT, dl.suggestedFilename());
    await dl.saveAs(dest);
    console.log('  saved', dest);
  } catch (e) {
    console.log('  FAILED at', i, e.message.split('\n')[0]);
    const after = await page.evaluate(() => ({ url: location.href, links: document.querySelectorAll('.results a[download]').length, status: document.querySelector('.status')?.textContent }));
    console.log('  state', JSON.stringify(after));
  }
}
await browser.close();
