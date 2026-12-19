import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const out = {};

// ---------- controls at desktop: zoom, parity, upload-again replace, drag-drop ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  const steps = [];
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  const zoomLabel = page.locator('.preview-zoom-label');
  await zoomLabel.waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  steps.push(`zoom initial=${await zoomLabel.innerText()}`);
  await page.locator('[data-zoom-in]').click();
  steps.push(`zoom after + =${await zoomLabel.innerText()}`);
  await page.locator('[data-zoom-out]').click();
  steps.push(`zoom after − =${await zoomLabel.innerText()}`);
  await page.locator('[data-zoom-fit]').click();
  steps.push(`zoom after Fit=${await zoomLabel.innerText()}`);

  steps.push(`parity initial=${await page.locator('select[name=parity]').inputValue()}`);
  await page.locator('select[name=parity]').selectOption('even');
  steps.push(`parity even=${await page.locator('select[name=parity]').inputValue()}`);

  const fcPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const fc = await fcPromise;
  steps.push(`filechooser opened multiple=${fc.isMultiple()}`);
  await fc.setFiles(path.join(corpus, 'twelve-pages.pdf'));
  await page.waitForTimeout(1200);
  steps.push(`after replace meta=${JSON.stringify(await page.locator('.converter-preview-meta').innerText())} parity=${await page.locator('select[name=parity]').inputValue()}`);

  const bytes = await readFile(path.join(corpus, 'rotated.pdf'));
  await page.evaluate(async ({ b64, name }) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const file = new File([bin], name, { type: 'application/pdf' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const target = document.querySelector('[data-wb-drop]');
    for (const type of ['dragenter', 'dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
  }, { b64: bytes.toString('base64'), name: 'rotated.pdf' });
  await page.waitForTimeout(1200);
  steps.push(`after drop meta=${JSON.stringify(await page.locator('.converter-preview-meta').innerText())}`);
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 60000 });
  steps.push(`run after drop meta=${JSON.stringify(await page.locator('[data-wb-meta]').innerText())} err=${JSON.stringify(await page.locator('[data-wb-error]').innerText())}`);
  out.controls = { steps, logs };
  await page.close();
}

// ---------- mobile functional run 390x844 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'mixed-sizes.pdf'));
  await page.locator('select[name=parity]').waitFor({ state: 'visible' });
  await page.locator('select[name=parity]').selectOption('even');
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 60000 });
  const meta = await page.locator('[data-wb-meta]').innerText();
  const err = await page.locator('[data-wb-error]').innerText();
  let filename = null;
  if (!err.trim() && await page.locator('[data-wb-actions] a').count()) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a').first().click()]);
    filename = dl.suggestedFilename();
    await dl.saveAs('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/downloads/mobile-mixed-even.pdf');
  }
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/mobile-result.png', fullPage: true });
  out.mobile = { meta, err, filename, overflow, logs };
  await page.close();
}

await browser.close();
console.log(JSON.stringify(out, null, 2));
