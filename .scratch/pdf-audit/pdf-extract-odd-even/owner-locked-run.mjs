import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const lockedPath = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/owner-locked-content.pdf';

try {
  const task = getDocument({ data: new Uint8Array(await readFile(lockedPath)) });
  const doc = await task.promise;
  const c = await (await doc.getPage(1)).getTextContent();
  console.log('input opens without password:', doc.numPages, 'pages; page1 text=', JSON.stringify(c.items.map((it) => ('str' in it ? it.str : '')).join(' ').trim()));
  await task.destroy();
} catch (e) {
  console.log('input pdfjs error:', e.name, e.message);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 250)}`); });
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(lockedPath);
await page.locator('select[name=parity]').waitFor({ state: 'visible' });
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 90000 });
const meta = await page.locator('[data-wb-meta]').innerText();
const err = await page.locator('[data-wb-error]').innerText();
console.log('tool meta=', JSON.stringify(meta), 'err=', JSON.stringify(err), 'links=', await page.locator('[data-wb-actions] a').count());
if (await page.locator('[data-wb-actions] a').count()) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a').first().click()]);
  const out = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/downloads/owner-locked-odd.pdf';
  await dl.saveAs(out);
  try {
    const task = getDocument({ data: new Uint8Array(await readFile(out)), stopAtErrors: true });
    const doc = await task.promise;
    console.log('output opens:', doc.numPages, 'pages');
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      console.log(`  page ${i} text=`, JSON.stringify(c.items.map((it) => ('str' in it ? it.str : '')).join(' ').trim()));
    }
    await task.destroy();
  } catch (e) {
    console.log('output pdfjs error:', e.name, '-', e.message);
  }
  await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/owner-locked-result.png' });
}
console.log('logs=', JSON.stringify(logs));
await browser.close();
