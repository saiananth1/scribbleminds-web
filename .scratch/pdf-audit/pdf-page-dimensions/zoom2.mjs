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
const label = () => page.locator('[data-zoom-label]').innerText();
const papers = () => page.locator('.preview-paper').evaluateAll(els => els.map(e => `${e.dataset.width}x${e.dataset.height} css:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
console.log('initial label:', await label(), 'papers:', JSON.stringify(await papers()));
for (let i = 0; i < 3; i++) {
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(700);
  console.log('after +:', await label(), 'papers:', JSON.stringify((await papers()).slice(0, 2)));
}
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForTimeout(700);
console.log('after -:', await label());
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForTimeout(700);
console.log('after fit:', await label());
// max/min bounds
for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(800);
console.log('after many +:', await label(), 'plus disabled:', await page.getByRole('button', { name: 'Zoom in' }).isDisabled());
for (let i = 0; i < 15; i++) await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForTimeout(800);
console.log('after many -:', await label(), 'minus disabled:', await page.getByRole('button', { name: 'Zoom out' }).isDisabled());

// rotated preview vs table
await page.getByRole('button', { name: 'Upload again' }).click().catch(e => console.log('upload again click error', e.message));
await page.locator('[data-wb-file]').setInputFiles(corpus + '/rotated.pdf');
await page.waitForTimeout(2500);
console.log('\nrotated table:', JSON.stringify(await page.locator('main table').evaluateAll(ts => ts.map(t => [...t.rows].map(r => [...r.cells].map(c => c.textContent.trim()))))));
console.log('rotated preview papers:', JSON.stringify(await papers()));
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
