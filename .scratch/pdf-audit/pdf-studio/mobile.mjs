// Mobile (390x844) functional spot-check of the four pdf-studio modes.
import { chromium } from 'playwright';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PDFDocument } = require('pdf-lib');
const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => logs.push(String(e).slice(0, 200)));
for (const [mode, pages, degrees] of [['rotate', '', '90'], ['delete', '2', ''], ['extract', '2', ''], ['reverse', '', '']]) {
  await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
  await page.locator('input[data-wb-file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
  await page.waitForTimeout(700);
  await page.locator('[name=mode]').selectOption(mode);
  if (pages) await page.locator('[name=pages]').fill(pages);
  if (degrees) await page.locator('[name=degrees]').fill(degrees);
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]') || (document.querySelector('[data-wb-error]')?.textContent ?? '').trim(), null, { timeout: 20000 }).catch(() => {});
  const b64 = await page.evaluate(async () => {
    const a = document.querySelector('[data-wb-actions] a[download]');
    if (!a) return null;
    const arr = new Uint8Array(await (await fetch(a.href)).arrayBuffer());
    let s = '';
    for (let i = 0; i < arr.length; i += 0x8000) s += String.fromCharCode(...arr.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const meta = await page.locator('[data-wb-meta]').innerText().catch(() => '');
  let pagesOut = 0;
  if (b64) pagesOut = (await PDFDocument.load(Buffer.from(b64, 'base64'), { ignoreEncryption: true })).getPageCount();
  console.log(mode.padEnd(8), 'meta=', JSON.stringify(meta), 'pagesOut=', pagesOut);
}
console.log('console errors:', logs);
await browser.close();
