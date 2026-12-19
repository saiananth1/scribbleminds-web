import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 250)}`); });
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
await page.locator('select[name=parity]').selectOption('even');
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim());

// Export As menu
const exportBtn = page.getByRole('button', { name: 'Export As' });
console.log('export visible=', await exportBtn.isVisible());
await exportBtn.click();
await page.waitForTimeout(300);
const menu = await page.evaluate(() => [...document.querySelectorAll('button, a')].filter((e) => e.offsetParent !== null && /Image|Export|PDF/i.test(e.textContent)).map((e) => e.textContent.trim()));
console.log('menu items=', JSON.stringify(menu));
const png = page.getByRole('button', { name: 'Image (.png)' });
if (await png.count()) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), png.click()]);
  console.log('png download=', dl?.suggestedFilename() || 'none');
  if (dl) await dl.saveAs('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/downloads/export-simple-even.png');
} else {
  console.log('png option not found');
}

// Print
const printBtn = page.locator('button[aria-label^="Print result"]');
if (await printBtn.count()) {
  await printBtn.click();
  await page.waitForTimeout(1000);
  console.log('print clicked; extra pages=', page.context().pages().length);
}

// Reset tool
await page.locator('[data-app-reset]').click();
await page.waitForTimeout(600);
console.log('after reset: fileInputVisible=', await page.locator('input[type=file]').isVisible(), 'parityVisible=', await page.locator('select[name=parity]').isVisible().catch(() => false), 'parity=', await page.locator('select[name=parity]').inputValue().catch(() => 'n/a'), 'meta=', JSON.stringify(await page.locator('[data-wb-meta]').innerText()));
console.log('logs=', JSON.stringify(logs));
await browser.close();
