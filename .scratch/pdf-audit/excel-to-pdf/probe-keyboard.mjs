import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome' });
for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(BASE + '/app/excel-to-pdf/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
  let focused = '';
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    focused = await page.evaluate(() => {
      const el = document.activeElement;
      return el ? `${el.tagName.toLowerCase()}[${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}]` : 'none';
    });
    if (/choose excel/i.test(focused)) break;
  }
  console.log(vp.width, 'reached:', focused);
  const chooser = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await page.keyboard.press('Enter');
  const fc = await chooser;
  console.log(vp.width, 'Enter opened file chooser:', Boolean(fc));
  await page.close();
}
await browser.close();
