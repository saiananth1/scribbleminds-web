import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
await page.waitForTimeout(2500);
const dump = async (tag) => {
  const d = await page.evaluate(() => ({
    label: document.querySelector('[data-zoom-label]')?.textContent,
    buttons: [...document.querySelectorAll('[data-zoom-in],[data-zoom-out],[data-zoom-fit]')].map(b => ({ kind: b.hasAttribute('data-zoom-in') ? 'in' : b.hasAttribute('data-zoom-out') ? 'out' : 'fit', disabled: b.disabled, vis: !!b.offsetParent, parent: b.parentElement?.className })),
    zoomGroups: document.querySelectorAll('.preview-zoom').length,
  }));
  console.log(tag, JSON.stringify(d));
};
await dump('initial');
for (let i = 0; i < 7; i++) {
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(300);
  await dump('after +' + (i + 1));
}
await page.waitForTimeout(1500);
await dump('settled at max');
await page.getByRole('button', { name: 'Zoom out' }).click({ force: true });
await page.waitForTimeout(1000);
await dump('after forced zoom-out');
await browser.close();
