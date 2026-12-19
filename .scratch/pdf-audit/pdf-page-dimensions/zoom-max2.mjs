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
    buttons: [...document.querySelectorAll('[data-zoom-in],[data-zoom-out],[data-zoom-fit]')].map(b => ({ kind: b.hasAttribute('data-zoom-in') ? 'in' : b.hasAttribute('data-zoom-out') ? 'out' : 'fit', disabled: b.disabled })),
  }));
  console.log(tag, JSON.stringify(d));
};
for (let i = 0; i < 9; i++) {
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(250);
}
await page.waitForTimeout(2000);
await dump('at max');
console.log('is Zoom out disabled:', await page.getByRole('button', { name: 'Zoom out' }).isDisabled());
// try normal click with short timeout
try {
  await page.getByRole('button', { name: 'Zoom out' }).click({ timeout: 3000 });
  await page.waitForTimeout(800);
  await dump('after zoom out');
} catch (e) { console.log('zoom out click failed:', e.message.split('\n')[0]); }
await browser.close();
