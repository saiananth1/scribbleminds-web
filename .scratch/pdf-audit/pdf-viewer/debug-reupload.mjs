import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = path.resolve(here, '../../../.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto('http://127.0.0.1:4361/app/pdf-viewer/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('input[type=file]', { state: 'attached' });
await page.locator('input[type=file]').first().setInputFiles(path.join(corpus, 'simple-3p.pdf'));
await page.waitForSelector('[data-stage] canvas', { timeout: 45000 });
const dump = async (label) => console.log(label, JSON.stringify(await page.evaluate(() => ({
  clearHidden: document.querySelector('[data-clear]')?.hidden,
  clearText: document.querySelector('[data-clear]')?.textContent?.trim(),
  clearDisabled: document.querySelector('[data-clear]')?.disabled,
  reuploadDisabled: document.querySelector('[data-pdf-reupload]')?.disabled,
  status: document.querySelector('[data-status]')?.textContent?.trim(),
  error: document.querySelector('[data-error]')?.textContent?.trim(),
  pages: document.querySelector('[data-viewer-pages]')?.textContent?.trim(),
}))));
await dump('after first load');
const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), page.getByRole('button', { name: /Upload again/ }).first().click()]);
console.log('chooser', Boolean(chooser));
if (chooser) {
  await chooser.setFiles(path.join(corpus, 'twelve-pages.pdf'));
}
await page.waitForTimeout(2500);
await dump('after reupload');
console.log('clear count', await page.locator('[data-clear]').count(), 'visible', await page.locator('[data-clear]').isVisible().catch(() => 'gone'));
await page.screenshot({ path: path.join(here, 'shots', 'debug-reupload.png') });
await context.close();
await browser.close();
