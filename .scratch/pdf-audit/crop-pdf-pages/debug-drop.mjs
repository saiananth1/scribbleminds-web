import { chromium } from 'playwright';
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const b64 = await (await import('node:fs/promises')).readFile(`${CORPUS}/simple-3p.pdf`, 'base64');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', e => console.log('pageerror', e));
page.on('console', m => console.log('console', m.type(), m.text()));
await page.goto(`${BASE}/app/crop-pdf-pages/`);
const info = await page.evaluate(async (base64) => {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const file = new File([bytes], 'dropped.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const drop = document.querySelector('[data-drop]');
  const ev = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
  const hasDt = Boolean(ev.dataTransfer);
  const count = ev.dataTransfer?.files?.length ?? -1;
  drop.dispatchEvent(ev);
  return { hasDt, count };
}, b64);
console.log(info);
await page.waitForTimeout(3000);
console.log(await page.evaluate(() => ({
  status: document.querySelector('[data-status]')?.textContent,
  error: document.querySelector('[data-error]')?.textContent,
  rows: document.querySelectorAll('[data-list] > li').length,
  clearHidden: document.querySelector('[data-clear]')?.hidden,
})));
await browser.close();
