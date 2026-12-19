import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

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

const probe = await page.evaluate(async () => {
  const links = [...document.querySelectorAll('.results a[download]')];
  const out = [];
  for (const [i, a] of links.entries()) {
    let status = '';
    try {
      const res = await fetch(a.href);
      const buf = new Uint8Array(await res.arrayBuffer());
      status = `${res.status} ${buf.length}B ${Array.from(buf.slice(0, 8)).map(b => b.toString(16)).join(' ')}`;
    } catch (e) { status = `FETCH ERR ${e.message}`; }
    out.push({ i, download: a.download, href: a.href, status });
  }
  return out;
});
for (const p of probe) console.log(p.i, p.download, p.status, p.href.slice(0, 60));

// Try clicking link 10 via JS
await page.evaluate(() => document.querySelectorAll('.results a[download]')[10].click());
try {
  const [dl] = await [await Promise.race([
    page.waitForEvent('download', { timeout: 10000 }),
    new Promise((resolve) => setTimeout(() => resolve('timeout'), 10500)),
  ])];
  console.log('JS click result:', dl === 'timeout' ? 'timeout' : dl.suggestedFilename());
} catch (e) { console.log('JS click error', e.message.split('\n')[0]); }

// dispatch a MouseEvent instead
await page.evaluate(() => document.querySelectorAll('.results a[download]')[10].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
try {
  const dl = await page.waitForEvent('download', { timeout: 10000 });
  console.log('dispatch click result:', dl.suggestedFilename());
} catch (e) { console.log('dispatch click timeout'); }

await browser.close();
