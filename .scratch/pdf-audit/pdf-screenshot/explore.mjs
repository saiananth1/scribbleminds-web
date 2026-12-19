import { chromium } from 'playwright';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
for (const route of ['/pdf-tools/pdf-screenshot/', '/app/pdf-screenshot/']) {
  const resp = await page.goto(base + route, { waitUntil: 'networkidle' });
  console.log('ROUTE', route, resp && resp.status(), 'title:', await page.title());
  const fields = await page.$$eval('[data-wb-field], label, input, select, button', (els) =>
    els.slice(0, 80).map((el) => ({
      tag: el.tagName,
      id: el.id,
      name: el.getAttribute('name'),
      type: el.getAttribute('type'),
      field: el.getAttribute('data-wb-field'),
      text: (el.textContent || '').trim().slice(0, 60),
      min: el.getAttribute('min'),
      max: el.getAttribute('max'),
      step: el.getAttribute('step'),
      placeholder: el.getAttribute('placeholder'),
      aria: el.getAttribute('aria-label'),
    })),
  );
  console.log(JSON.stringify(fields, null, 1));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-screenshot/explore-${route.includes('/app/') ? 'app' : 'landing'}.png`, fullPage: true });
}
await browser.close();
