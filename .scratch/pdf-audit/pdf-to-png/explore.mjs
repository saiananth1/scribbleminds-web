import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const corpus = resolve(here, '../../pdf-edge-corpus/files');
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4361';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

for (const route of ['/pdf-tools/pdf-to-png/', '/app/pdf-to-png/']) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  console.log('\n########## ROUTE ' + route + ' ##########');
  console.log('title:', await page.title());
  console.log('h1:', await page.locator('h1').allInnerTexts());
  await page.screenshot({ path: resolve(here, `explore-${route.includes('/app/') ? 'app' : 'landing'}-empty.png`) });
}

// Open a file in the app route and dump the workspace state.
await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
]);
await chooser.setFiles(resolve(corpus, 'simple-3p.pdf'));
await page.waitForTimeout(2500);
console.log('\n########## APP AFTER FILE ##########');
const visible = await page.evaluate(() => [...document.querySelectorAll('button, input, select, a, [role="button"]')]
  .filter((el) => {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetParent !== null;
  })
  .map((el) => `${el.tagName.toLowerCase()}${el.type ? `[${el.type}]` : ''}: ${(el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 70)}`));
console.log(visible.join('\n'));
console.log('\nmain text:\n' + (await page.locator('main').innerText()).slice(0, 2500));
await page.screenshot({ path: resolve(here, 'explore-app-file.png'), fullPage: false });

// Convert and dump results.
await page.getByRole('button', { name: 'Convert to PNG' }).click();
await page.waitForSelector('[data-results]:not([hidden]) a[download]', { timeout: 60000 }).catch(() => console.log('no results link appeared'));
await page.waitForTimeout(1500);
console.log('\n########## APP AFTER CONVERT ##########');
console.log((await page.locator('[data-results]').innerText()).slice(0, 2500));
console.log('links:', await page.locator('[data-results] a[download]').count());
await page.screenshot({ path: resolve(here, 'explore-app-results.png'), fullPage: false });

console.log('\nLOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
