import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4361/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
await page.locator('[data-wb-file]').setInputFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(2000);
const label = () => page.locator('[data-zoom-label]').innerText();
console.log('start:', await label());
for (let i = 0; i < 3; i++) {
  const disabled = await page.getByRole('button', { name: 'Zoom out' }).isDisabled();
  console.log(`click ${i}: minus disabled=${disabled}`);
  if (disabled) break;
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.waitForTimeout(500);
  console.log('  label:', await label());
}
await browser.close();
