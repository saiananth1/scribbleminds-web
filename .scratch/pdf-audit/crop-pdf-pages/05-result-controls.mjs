// Crop-guide interactions and post-export controls for /app/crop-pdf-pages/.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const log = [];
const errors = [];
const rec = (name, value) => { log.push({ name, value }); console.log(name, '=>', JSON.stringify(value)); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

const margins = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-margin]')].map(i => [i.dataset.margin, i.value])));
const maskBox = () => page.locator('[data-crop-mask]').boundingBox();

await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(800);
for (const [side, value] of Object.entries({ top: 10, right: 5, bottom: 15, left: 20 })) await page.locator(`[data-margin="${side}"]`).fill(String(value));
await page.waitForTimeout(300);
rec('margins-start', await margins());

// Drag the mask body.
let box = await maskBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
rec('margins-after-move-drag', await margins());

// Drag the bottom-right handle.
box = await maskBox();
await page.mouse.move(box.x + box.width - 2, box.y + box.height - 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width - 2 - 30, box.y + box.height - 2 - 30, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
rec('margins-after-se-drag', await margins());

// Keyboard on a handle.
await page.locator('[data-crop-handle="n"]').focus();
await page.keyboard.press('ArrowDown');
rec('margins-after-arrow', await margins());
await page.keyboard.press('Shift+ArrowDown');
rec('margins-after-shift-arrow', await margins());

// Native arrow stepping in a margin input.
await page.locator('[data-margin="top"]').focus();
await page.keyboard.press('ArrowUp');
rec('margin-input-arrow', await margins());

// Reset then produce a result.
await page.locator('[data-crop-reset]').click();
await page.locator('[data-margin="top"]').fill('10');
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]');
await page.waitForTimeout(600);
rec('result-buttons', await page.evaluate(() => [...document.querySelectorAll('[data-results] button, [data-results] a')].map(el => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80))));
rec('continue-links', await page.evaluate(() => [...document.querySelectorAll('[data-result-continue] a')].map(a => ({ text: a.textContent.trim().replace(/\s+/g, ' '), href: a.getAttribute('href') }))));

// Export As menu.
await page.getByRole('button', { name: 'Export As' }).click();
await page.waitForTimeout(200);
rec('export-menu', await page.evaluate(() => [...document.querySelectorAll('.compress-menu button')].map(b => ({ text: b.textContent.trim(), hidden: b.closest('[hidden]') !== null }))));
const jpgButton = page.locator('.compress-menu button', { hasText: /JPG/i }).first();
const dlPromise = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
await jpgButton.click();
const jpgDownload = await dlPromise;
if (jpgDownload) {
  const saved = `${OUT}export-as-${jpgDownload.suggestedFilename()}`;
  await jpgDownload.saveAs(saved);
  rec('export-jpg-download', { filename: jpgDownload.suggestedFilename(), saved });
} else {
  rec('export-jpg-download', 'no download event');
}
rec('export-status', await page.locator('[data-status]').textContent());

// Delete result.
await page.getByRole('button', { name: /Delete result/ }).click();
await page.waitForTimeout(800);
rec('after-delete', await page.evaluate(() => ({ resultsHidden: document.querySelector('[data-results]')?.hidden, rows: document.querySelectorAll('[data-list] > li').length, controlsHidden: document.querySelector('[data-controls]')?.hidden })));

// Re-run and Start over.
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li');
await page.locator('[data-margin="top"]').fill('5');
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]');
await page.getByRole('button', { name: /Start over/ }).click();
await page.waitForTimeout(500);
rec('after-start-over', await page.evaluate(() => ({ status: document.querySelector('[data-status]')?.textContent, rows: document.querySelectorAll('[data-list] > li').length, controlsHidden: document.querySelector('[data-controls]')?.hidden, margins: [...document.querySelectorAll('[data-margin]')].map(i => i.value) })));

// Print result (last: headless print may be a no-op).
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/one-page.pdf`);
await page.waitForSelector('[data-list] > li');
await page.locator('[data-margin="top"]').fill('5');
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]');
await page.getByRole('button', { name: /Print result/ }).click();
await page.waitForTimeout(2500);
rec('print-status', await page.locator('[data-status]').textContent());

await browser.close();
await writeFile(`${OUT}05-result-controls.json`, JSON.stringify({ log, errors }, null, 2));
console.log('ERRORS:', errors);
