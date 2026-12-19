import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4321/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
try {
  const p = page.waitForEvent('filechooser', { timeout: 4000 });
  await page.locator('[data-choose]').click();
  const fc = await p;
  console.log('waitForEvent works');
} catch (e) { console.log('waitForEvent FAILED:', e.message.split('\n')[0]); }
await browser.close();
