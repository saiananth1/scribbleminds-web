import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

for (const route of ['/pdf-tools/pdf-to-html/', '/app/pdf-to-html/']) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  console.log('\n########## ROUTE ' + route + ' ##########');
  console.log('title:', await page.title());
  console.log('h1:', await page.locator('h1').allInnerTexts());
  const controls = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('main button, main a, main input, main select, main textarea, main [role="button"], main [role="tab"], main [role="switch"]').forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      out.push({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || '',
        role: el.getAttribute('role') || '',
        text: (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        href: el.getAttribute('href') || '',
        download: el.hasAttribute('download'),
        disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
        vis: cs.display + '/' + cs.visibility,
      });
    });
    return out;
  });
  console.log('controls:', JSON.stringify(controls, null, 1));
  const fileInputs = await page.locator('input[type="file"]').count();
  console.log('file inputs:', fileInputs, 'accept:', await page.locator('input[type="file"]').first().getAttribute('accept').catch(() => null));
  const sampleBtn = page.getByRole('button', { name: /sample/i }).first();
  console.log('sample button count:', await sampleBtn.count());
  const primary = page.getByRole('button', { name: /Convert to HTML|PDF To HTML/i });
  console.log('primary count:', await primary.count(), 'names:', await primary.allInnerTexts().catch(() => []));
}
console.log('\nLOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
