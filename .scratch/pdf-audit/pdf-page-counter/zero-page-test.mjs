import { chromium } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (!['debug', 'log', 'info'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:4361/app/pdf-page-counter/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/zero-page.pdf');
await page.waitForTimeout(2500);
console.log(await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const meta = q('[data-wb-meta]');
  const err = q('[data-wb-error]');
  return {
    stage: q('.wb-shell')?.getAttribute('data-wb-stage'),
    meta: meta && !meta.hidden ? meta.textContent.trim() : '',
    error: err && !err.hidden ? err.textContent.trim() : '',
    status: q('[data-wb-status]')?.textContent.trim(),
    table: q('.wb-table')?.textContent.trim() ?? '',
    preview: q('[data-wb-preview]')?.innerText.replace(/\s+/g, ' ').slice(0, 300),
  };
}));
console.log('logs:', logs);
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/zero-page.png', fullPage: true });
await browser.close();
