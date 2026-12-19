import { chromium, devices } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

// 1) mobile overlap check, scrolled to the Basic row
const mobile = await browser.newContext({ ...devices['iPhone 13'] });
const mpage = await mobile.newPage();
await mpage.goto(`${BASE}/app/compress-pdf/`);
await mpage.locator('input[type=file]').first().setInputFiles(`${CORPUS}/acroform.pdf`);
await mpage.waitForTimeout(800);
const basic = mpage.locator('label', { hasText: 'Basic' }).first();
await basic.scrollIntoViewIfNeeded();
const overlap = await mpage.evaluate(() => {
  const label = [...document.querySelectorAll('label')].find(l => /Basic/.test(l.textContent || ''));
  const run = document.querySelector('button[type=submit], .converter-panel-actions .button');
  if (!label) return 'no Basic';
  const r = label.getBoundingClientRect();
  const s = run?.getBoundingClientRect();
  const intersects = s && !(s.top >= r.bottom || s.bottom <= r.top || s.left >= r.right || s.right <= r.left);
  const target = document.elementFromPoint(Math.min(innerWidth - 1, r.left + r.width / 2), Math.max(0, Math.min(innerHeight - 1, r.top + r.height / 2)));
  return { intersects, rect: [r.x, r.y, r.width, r.height].map(Math.round), stickyBar: s && [s.x, s.y, s.width, s.height].map(Math.round), target: target?.tagName + '.' + target?.className };
});
console.log('mobile overlap:', overlap);
await mobile.close();

// 2) protected pdf on extract-pdf-images
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
await page.goto(`${BASE}/app/extract-pdf-images/`);
await page.locator('input[type=file]').first().setInputFiles(`${CORPUS}/protected.pdf`);
await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'Extract JPEGs', exact: true }).click();
await page.waitForTimeout(4000);
for (const sel of ['[data-error]', '[data-group-error]', '[data-wb-error]', '.form-error', '.pdf-error', '[data-status]']) {
  const n = await page.locator(sel).count();
  if (n) console.log(sel, JSON.stringify((await page.locator(sel).first().innerText()).slice(0, 300)));
}
await page.screenshot({ path: '.scratch/pdf-audit/protected-extract-images.png', fullPage: true });
await browser.close();
