import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
await page.waitForTimeout(2500);

const state = async () => page.evaluate(() => ({
  zoomTexts: [...document.querySelectorAll('[data-zoom]')].map(e => e.textContent),
  sheetWidths: [...document.querySelectorAll('[data-sheet]')].map(e => e.style.width || getComputedStyle(e).width),
  stageWidth: document.querySelector('[data-stage]')?.clientWidth,
  sheetCount: document.querySelectorAll('[data-page-index]').length,
  status: document.querySelector('[data-preview-status]')?.textContent,
  uploadAgainCount: [...document.querySelectorAll('button')].filter(b => /upload again/i.test(b.textContent) || b.getAttribute('aria-label') === 'Upload again').length,
  zoomButtons: [...document.querySelectorAll('[data-zoom-in],[data-zoom-out],[data-zoom-fit]')].map(b => ({ text: b.textContent.trim(), visible: !!b.offsetParent })),
}));
console.log('initial:', JSON.stringify(await state(), null, 1));
for (let i = 0; i < 3; i++) {
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(500);
  console.log('after +' + (i + 1) + ':', JSON.stringify(await state()));
}
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForTimeout(500);
console.log('after -:', JSON.stringify(await state()));
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForTimeout(500);
console.log('after fit:', JSON.stringify(await state()));
// upload again behavior
await page.getByRole('button', { name: 'Upload again' }).click();
await page.waitForTimeout(800);
console.log('after upload again:', JSON.stringify(await state(), null, 1));
console.log('file input count/visible:', await page.locator('[data-wb-file]').count(), await page.locator('[data-wb-file]').isVisible());
console.log('table count:', await page.locator('main table').count());
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
