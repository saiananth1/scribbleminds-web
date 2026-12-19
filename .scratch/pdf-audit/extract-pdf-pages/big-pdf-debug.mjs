import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:4321';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-pages/fixtures';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(`${BASE}/app/extract-pdf-pages/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(`${FIX}/hundred-one-pages.pdf`);
await page.waitForTimeout(3000);
console.log(JSON.stringify({
  status: await page.locator('[data-status]').innerText(),
  error: await page.locator('[data-error]').innerText(),
  controlsHidden: await page.locator('[data-controls]').isHidden(),
}));
await browser.close();
