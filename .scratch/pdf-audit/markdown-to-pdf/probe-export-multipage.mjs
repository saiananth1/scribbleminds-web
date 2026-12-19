import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });

const waitDone = () => page.waitForFunction(() => {
  const m = document.querySelector('[data-wb-meta]');
  return m && !m.hidden && m.textContent.trim() && !document.querySelector('[data-wb-run]')?.disabled;
}, { timeout: 120000 });

// Multi-page doc -> Export As jpg should yield a ZIP.
const multi = await readFile(`${OUT}/fixtures/multi-page.md`, 'utf8');
await page.locator('.wb-md-textarea').fill(multi);
await waitDone();
console.log('multi meta:', await page.locator('[data-wb-meta]').textContent());
await page.getByRole('button', { name: 'Export As' }).click();
const [zipDownload] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.getByRole('menuitem', { name: 'Image (.jpg)' }).click()]);
const zipPath = `${OUT}/downloads/multi-page-jpg.zip`;
await zipDownload.saveAs(zipPath);
const zipBytes = await readFile(zipPath);
console.log('multi export suggested:', zipDownload.suggestedFilename(), 'bytes:', zipBytes.length, 'magic PK:', zipBytes[0] === 0x50 && zipBytes[1] === 0x4b);
const status = await page.locator('[data-wb-status]').textContent();
console.log('multi export status:', status);

// 1-page jpg dimensions.
const jpgBytes = await readFile(`${OUT}/downloads/controls-export.jpg`);
const decoded = jpeg.decode(jpgBytes, { useTArray: true });
console.log('single jpg dims:', decoded.width, 'x', decoded.height);

// Huge doc -> Export As must refuse with a clear limit message.
const huge = await readFile(`${OUT}/fixtures/huge-doc.md`, 'utf8');
await page.evaluate((value) => { const ta = document.querySelector('.wb-md-textarea'); ta.value = value; ta.dispatchEvent(new Event('input', { bubbles: true })); }, huge);
await waitDone();
console.log('huge meta:', await page.locator('[data-wb-meta]').textContent());
await page.getByRole('button', { name: 'Export As' }).click();
await page.getByRole('menuitem', { name: 'Image (.png)' }).click();
await page.waitForTimeout(2500);
const hugeState = await page.evaluate(() => ({
  error: document.querySelector('[data-wb-error]')?.hidden ? '' : document.querySelector('[data-wb-error]')?.textContent?.trim(),
  status: document.querySelector('[data-wb-status]')?.textContent?.trim(),
  triggerDisabled: document.querySelector('.compress-export > button')?.disabled,
}));
console.log('huge export state:', JSON.stringify(hugeState));
console.log('errors:', errors);
await page.screenshot({ path: `${OUT}/screens/huge-export-error.png`, fullPage: true });
await context.close();
await browser.close();
