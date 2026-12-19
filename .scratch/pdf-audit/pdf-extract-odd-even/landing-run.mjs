import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/downloads';
const browser = await chromium.launch();
for (const viewport of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = [];
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 250)}`); });
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${base}/pdf-tools/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('select[name=parity]').waitFor({ state: 'visible' });
  await page.locator('select[name=parity]').selectOption('even');
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 90000 });
  const meta = await page.locator('[data-wb-meta]').innerText();
  const err = await page.locator('[data-wb-error]').innerText();
  const links = await page.locator('[data-wb-actions] a').count();
  let pages = null;
  if (links) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a').first().click()]);
    const p = path.join(outDir, `landing-${viewport.label}-simple-even.pdf`);
    await dl.saveAs(p);
    const doc = await PDFDocument.load(await readFile(p));
    pages = doc.getPageCount();
    console.log(`${viewport.label} landing download=${dl.suggestedFilename()} pages=${pages}`);
  }
  const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  console.log(`${viewport.label} landing meta=${JSON.stringify(meta)} err=${JSON.stringify(err)} links=${links} overflow=${JSON.stringify(overflow)} logs=${JSON.stringify(logs)}`);
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-extract-odd-even/landing-${viewport.label}-result.png`, fullPage: true });
  await page.close();
}
await browser.close();
