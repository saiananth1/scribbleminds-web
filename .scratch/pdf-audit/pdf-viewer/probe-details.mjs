import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = path.resolve(here, '../../../.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

async function open(fixture) {
  await page.goto('http://127.0.0.1:4361/app/pdf-viewer/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.locator('input[type=file]').first().setInputFiles(path.join(corpus, fixture));
  await page.waitForSelector('[data-stage] canvas', { timeout: 45000 });
  await page.waitForTimeout(400);
}

// 1. Page size info follows the current page in a mixed-size document.
await open('mixed-sizes.pdf');
const dims = [];
dims.push(await page.locator('[data-viewer-dims]').textContent());
for (let i = 1; i < 5; i++) {
  await page.locator('[data-list] button[data-preview-page]').nth(i).click();
  await page.waitForTimeout(700);
  dims.push(await page.locator('[data-viewer-dims]').textContent());
}
console.log('mixed-sizes dims by page:', JSON.stringify(dims));

// 2. Rotated pages: sheet aspect matches the rotated page size.
await open('rotated.pdf');
const rotated = await page.evaluate(async () => {
  const out = [];
  const sheets = [...document.querySelectorAll('[data-stage] [data-page-index]')];
  for (const [i, sheet] of sheets.entries()) {
    const rect = sheet.getBoundingClientRect();
    out.push({ i, ratio: +(rect.width / rect.height).toFixed(3) });
  }
  return out;
});
console.log('rotated sheet ratios:', JSON.stringify(rotated));

// 3. At 500% the sheet is left-aligned (safe center), so panning starts at 0.
await open('simple-3p.pdf');
for (let i = 0; i < 16; i++) { await page.getByRole('button', { name: 'Zoom in' }).click(); await page.waitForTimeout(60); }
await page.waitForTimeout(800);
const panStart = await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  const sheet = stage.querySelector('[data-sheet]');
  const sr = stage.getBoundingClientRect();
  const sh = sheet.getBoundingClientRect();
  return { zoom: document.querySelector('[data-zoom]').textContent, scrollLeft: stage.scrollLeft, stageLeft: Math.round(sr.left), sheetLeft: Math.round(sh.left), sheetWidth: Math.round(sh.width), stageWidth: stage.clientWidth };
});
console.log('pan start at 500%:', JSON.stringify(panStart));
await page.screenshot({ path: path.join(here, 'shots', 'probe-500-left-align.png') });

// 4. Switching page while at 500% keeps the 500% zoom and renders the new page.
await page.locator('[data-list] button[data-preview-page]').nth(2).click();
await page.waitForTimeout(1500);
const at500 = await page.evaluate(() => ({
  zoom: document.querySelector('[data-zoom]')?.textContent,
  current: document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index'),
  canvasOnCurrent: document.querySelector('[data-stage] [data-sheet] canvas') !== null,
  width: Math.round(document.querySelector('[data-stage] [data-sheet]').getBoundingClientRect().width),
}));
console.log('page switch at 500%:', JSON.stringify(at500));
await page.screenshot({ path: path.join(here, 'shots', 'probe-500-page-switch.png') });

// 5. Zoom out back to 50% renders fine.
for (let i = 0; i < 18; i++) { await page.getByRole('button', { name: 'Zoom out' }).click(); await page.waitForTimeout(40); }
await page.waitForTimeout(800);
console.log('at 50%:', JSON.stringify(await page.evaluate(() => ({ zoom: document.querySelector('[data-zoom]').textContent, status: document.querySelector('[data-preview-status]').textContent }))));
await page.screenshot({ path: path.join(here, 'shots', 'probe-50.png') });
console.log('errors:', JSON.stringify(errors));
await context.close();
await browser.close();
