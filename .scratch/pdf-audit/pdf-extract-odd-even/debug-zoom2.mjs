import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
let step = 'load';
page.on('pageerror', (e) => console.log(`PAGEERROR at [${step}]: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') console.log(`CONSOLE.ERROR at [${step}]: ${m.text().slice(0, 300)}`); });
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });

step = 'upload simple-3p';
await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
await page.waitForTimeout(1500);

step = 'zoom';
const zoom = page.locator('.preview-zoom-label');
console.log('initial zoom', await zoom.innerText());
const pageWidth = () => page.evaluate(() => document.querySelector('.pdf-preview-page, .preview-page, canvas')?.getBoundingClientRect().width);
console.log('page width initial', await pageWidth());
await page.locator('[data-zoom-in]').click();
await page.waitForTimeout(1500);
console.log('after + zoom', await zoom.innerText(), 'page width', await pageWidth());
await page.locator('[data-zoom-out]').click();
await page.waitForTimeout(1500);
console.log('after - zoom', await zoom.innerText(), 'page width', await pageWidth());
await page.locator('[data-zoom-fit]').click();
await page.waitForTimeout(1500);
console.log('after Fit zoom', await zoom.innerText(), 'page width', await pageWidth());

step = 'replace twelve-pages';
const fcPromise = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Upload again' }).click();
const fc = await fcPromise;
await fc.setFiles(path.join(corpus, 'twelve-pages.pdf'));
await page.waitForTimeout(2500);
console.log('after replace meta', await page.locator('.converter-preview-meta').innerText());

step = 'drop rotated';
const bytes = await readFile(path.join(corpus, 'rotated.pdf'));
await page.evaluate(async ({ b64, name }) => {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const file = new File([bin], name, { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const target = document.querySelector('[data-wb-drop]');
  for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
}, { b64: bytes.toString('base64'), name: 'rotated.pdf' });
await page.waitForTimeout(3000);
console.log('after drop meta', await page.locator('.converter-preview-meta').innerText());
await page.screenshot({ path: '.scratch/pdf-audit/pdf-extract-odd-even/debug-after-drop.png', fullPage: true });

step = 'done';
await browser.close();
