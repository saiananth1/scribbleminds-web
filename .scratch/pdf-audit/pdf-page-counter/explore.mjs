import { chromium } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';

const BASE = 'http://127.0.0.1:4361';
const FIXTURES = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => logs.push(`console.${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-page-counter/`, { waitUntil: 'networkidle' });
console.log('stage:', await page.locator('.wb-shell').getAttribute('data-wb-stage'));
console.log('body classes:', await page.locator('body').getAttribute('class'));
console.log('visible controls:');
for (const el of await page.locator('button:visible, input:visible, a.button:visible, label.button:visible').all()) {
  const text = (await el.innerText().catch(() => '')) || (await el.getAttribute('aria-label')) || (await el.getAttribute('class'));
  console.log('  -', el.constructor.name, JSON.stringify((text || '').trim().slice(0, 100)));
}
console.log('file inputs:', await page.locator('input[type=file]').count());

await page.locator('input[type=file]').first().setInputFiles(`${FIXTURES}/sixty-pages.pdf`);
await page.waitForTimeout(1500);
console.log('\nafter selecting sixty-pages:');
console.log('stage:', await page.locator('.wb-shell').getAttribute('data-wb-stage'));
console.log('meta:', JSON.stringify(await page.locator('[data-wb-meta]').innerText().catch(() => '')));
console.log('error:', JSON.stringify(await page.locator('[data-wb-error]').innerText().catch(() => '')));
console.log('status:', JSON.stringify(await page.locator('[data-wb-status]').innerText().catch(() => '')));
console.log('table text:', JSON.stringify((await page.locator('.wb-table').innerText().catch(() => '')).slice(0, 500)));
console.log('output html length:', (await page.locator('[data-wb-output]').innerHTML()).length);
console.log('logs:', logs);
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/explore-desktop-60.png', fullPage: true });
await browser.close();
