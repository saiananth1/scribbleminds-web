import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
for (const route of ['/pdf-tools/pdf-to-html/', '/app/pdf-to-html/']) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  console.log('\n########## ROUTE ' + route + ' ##########');
  console.log('URL now:', page.url());
  const main = await page.locator('main').innerText();
  console.log('MAIN TEXT:\n' + main.slice(0, 2000));
  const wb = await page.locator('[data-workbench], .workbench, [data-wb]').count();
  console.log('workbench containers:', wb);
  const names = await page.evaluate(() => [...document.querySelectorAll('button, [role="button"], [role="tab"], a[download]')].filter((el) => {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetParent !== null;
  }).map((el) => (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean));
  console.log('visible buttons/links-of-interest:', JSON.stringify(names.slice(0, 30)));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-to-html/explore-${route.includes('/app/') ? 'app' : 'landing'}.png`, fullPage: false });
}
await browser.close();
