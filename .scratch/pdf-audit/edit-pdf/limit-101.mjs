import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE:', m.text()); });
page.on('requestfailed', (r) => console.log('REQFAIL:', r.url(), r.failure()?.errorText));
page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log('NAVIGATED:', f.url()); });
await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForSelector('[data-picker]', { state: 'attached' });
await page.setInputFiles('[data-picker]', `${OUT}/101-pages.pdf`);
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(1000);
  const busy = await page.locator('[data-save]').isDisabled();
  const pickErr = (await page.locator('[data-pick-error]').textContent())?.trim();
  const wsHidden = await page.locator('[data-workspace]').isHidden();
  console.log(`t=${i + 1}s busy=${busy} wsHidden=${wsHidden} pickErr=${JSON.stringify(pickErr)}`);
  if (pickErr) break;
}
await page.screenshot({ path: `${OUT}/limit-101-pages.png` });
await browser.close();
