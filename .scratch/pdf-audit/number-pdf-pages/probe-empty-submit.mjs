// No-file submit: app hides Run until a file exists; landing may allow it.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch();
for (const route of ['/app/number-pdf-pages/', '/pdf-tools/number-pdf-pages/']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(BASE + route, { waitUntil: 'networkidle' });
  const runVisible = await page.locator('[data-run]').isVisible();
  if (!runVisible) {
    console.log(route, 'no-file: Run button hidden until a file is chosen');
    await page.close();
    continue;
  }
  await page.locator('[data-run]').click();
  await page.waitForTimeout(400);
  const empty = await page.evaluate(() => ({
    groupError: document.querySelector('[data-group-error]')?.textContent?.trim(),
    summary: document.querySelector('[data-error]')?.textContent?.trim(),
    links: [...document.querySelectorAll('[data-error-links] li')].map((li) => li.textContent.trim()),
    resultsHidden: document.querySelector('[data-results]')?.hidden,
  }));
  console.log(route, 'no-file:', JSON.stringify(empty));
  await page.close();
}
await browser.close();
