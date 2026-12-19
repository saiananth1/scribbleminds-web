import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-converter/', { waitUntil: 'domcontentloaded' });
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose file' }).click();
await (await chooser).setFiles({ name: 'simple-3p.pdf', mimeType: 'application/pdf', buffer: await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf') });
await page.waitForFunction(() => { const ws = document.querySelector('.converter-workspace'); return Boolean(ws && !ws.hidden); }, null, { timeout: 60000 });
console.log(await page.evaluate(() => {
  const sel = document.querySelector('.selection');
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Clear selection'));
  const drop = document.querySelector('.drop-zone');
  const controls = document.querySelector('.hero-controls');
  return {
    selectionHidden: sel?.hidden,
    selectionDisplay: sel ? getComputedStyle(sel).display : null,
    btnExists: !!btn,
    btnVisible: btn ? !!(btn.offsetWidth || btn.offsetHeight) : null,
    btnRect: btn?.getBoundingClientRect(),
    dropHidden: drop?.hidden,
    dropDisplay: drop ? getComputedStyle(drop).display : null,
    controlsDisplay: controls ? getComputedStyle(controls).display : null,
    bodyClass: document.body.className,
  };
}));
await browser.close();
