import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (let attempt = 1; attempt <= 3; attempt++) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let step = 'load';
  const errors = [];
  page.on('pageerror', (e) => errors.push(`[${step}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${step}] console.error: ${m.text().slice(0, 200)}`); });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  step = 'upload simple-3p';
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  step = 'zoom clicks';
  await page.locator('[data-zoom-in]').click();
  await page.locator('[data-zoom-out]').click();
  await page.locator('[data-zoom-fit]').click();
  step = 'parity';
  await page.locator('select[name=parity]').selectOption('even');
  step = 'replace twelve-pages';
  const fcPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const fc = await fcPromise;
  await fc.setFiles(path.join(corpus, 'twelve-pages.pdf'));
  await page.waitForTimeout(1200);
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
  await page.waitForTimeout(1500);
  step = 'run';
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 60000 });
  console.log(`attempt ${attempt}: errors=${JSON.stringify(errors)}`);
  await page.close();
}
await browser.close();
