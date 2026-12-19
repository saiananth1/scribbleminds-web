import { chromium } from 'playwright';
import path from 'node:path';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
const corpus = path.join(root, '.scratch/pdf-edge-corpus/files');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
const rec = (k, v) => console.log(k, '=', JSON.stringify(v));

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'long-names.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
const overflow = await page.evaluate(() => {
  const offenders = [];
  for (const el of document.querySelectorAll('[data-fields] *')) {
    const r = el.getBoundingClientRect();
    if (r.right > window.innerWidth + 1) offenders.push({ tag: el.tagName, cls: String(el.className), right: Math.round(r.right), text: el.textContent.slice(0, 60) });
  }
  return { docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, offenders: offenders.slice(0, 10), count: offenders.length };
});
rec('long names overflow', overflow);
await page.screenshot({ path: path.join(scratch, 'shots', 'mobile-long-names.png'), fullPage: true });

// re-choose the same file
await page.setInputFiles('[data-picker]', path.join(fixtures, 'long-names.pdf'));
await page.waitForTimeout(800);
rec('fields after re-choosing same file', await page.locator('[data-fields] .fill-control').count());
rec('error after re-choosing same file', (await page.textContent('[data-error]')).trim());

// drop a non-PDF onto the drop zone
await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
const csvBytes = [...(await import('node:fs')).readFileSync(path.join(corpus, 'wide-200.csv'))];
await page.evaluate((bytes) => {
  const file = new File([new Uint8Array(bytes)], 'wide-200.csv', { type: 'text/csv' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const drop = document.querySelector('[data-drop]');
  drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, csvBytes);
await page.waitForFunction(() => document.querySelector('[data-pick-error]')?.textContent.trim(), null, { timeout: 10000 });
rec('drop CSV error', (await page.textContent('[data-pick-error]')).trim());

// app route mobile: sticky save position
await page.goto(base + '/app/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'multi-field.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.waitForTimeout(500);
const appSticky = await page.evaluate(() => {
  const b = document.querySelector('.fill-actions').getBoundingClientRect();
  return { top: Math.round(b.top), bottom: Math.round(b.bottom), viewport: window.innerHeight, visible: Math.max(0, Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 0)) };
});
rec('app mobile sticky save box', appSticky);

console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
