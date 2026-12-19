import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

for (const route of ['/pdf-tools/txt-to-pdf/', '/app/txt-to-pdf/']) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  console.log('\n===', route, '===');
  console.log('title:', await page.title());
  const controls = await page.locator('button, input, select, a[download], [role=button]').evaluateAll((els) =>
    els.map((el) => ({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type'),
      text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 80),
      name: el.getAttribute('name'),
      accept: el.getAttribute('accept'),
      aria: el.getAttribute('aria-label'),
    })));
  console.log(JSON.stringify(controls, null, 1));
  const bodyHeight = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  console.log('scrollWidth/innerWidth:', bodyHeight);
}
console.log('\nerrors:', errors);
await browser.close();
