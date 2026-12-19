import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

for (const path of ['/pdf-tools/pdf-page-dimensions/', '/app/pdf-page-dimensions/']) {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  console.log('=== ' + path + ' ===');
  console.log('title:', await page.title());
  console.log('h1:', await page.locator('h1').first().innerText().catch(() => '(none)'));
  console.log('buttons:', JSON.stringify(await page.getByRole('button').allInnerTexts()));
  console.log('inputs:', JSON.stringify(await page.locator('input').evaluateAll((els) => els.map((e) => ({ type: e.type, name: e.name, accept: e.accept, id: e.id, label: e.getAttribute('aria-label') })))));
  console.log('labels:', JSON.stringify(await page.locator('label').allInnerTexts()));
  console.log('data-wb:', JSON.stringify(await page.locator('[data-wb-file], [data-wb-run], [data-wb-field]').evaluateAll((els) => els.map((e) => e.outerHTML.slice(0, 160)))));
  console.log('selects:', JSON.stringify(await page.locator('select').evaluateAll((els) => els.map((e) => ({ name: e.name, options: [...e.options].map((o) => o.text) })))));
  console.log('links:', JSON.stringify(await page.locator('main a').evaluateAll((els) => els.map((e) => e.textContent.trim()).filter(Boolean).slice(0, 40))));
  const overflow = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  console.log('overflow:', JSON.stringify(overflow));
}
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
