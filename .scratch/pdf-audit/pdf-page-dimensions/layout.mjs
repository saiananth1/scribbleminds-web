import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const logs = [];

for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  for (const route of ['/pdf-tools/pdf-page-dimensions/', '/app/pdf-page-dimensions/']) {
    const page = await browser.newPage({ viewport });
    page.on('console', (m) => { if (m.type() === 'error') logs.push(`${label} ${route} console: ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`${label} ${route} pageerror: ${e.message}`));
    page.on('requestfailed', (r) => logs.push(`${label} ${route} requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`));
    await page.goto(base + route, { waitUntil: 'networkidle' });
    const empty = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
    await page.waitForTimeout(2500);
    const state = await page.evaluate(() => {
      const main = document.querySelector('main');
      const table = main?.querySelector('table');
      const wrap = table?.parentElement;
      return {
        docScrollW: document.documentElement.scrollWidth,
        docClientW: document.documentElement.clientWidth,
        bodyScrollW: document.body.scrollWidth,
        mainScrollW: main?.scrollWidth, mainClientW: main?.clientWidth,
        tableW: table?.getBoundingClientRect().width,
        wrapClass: wrap?.className,
        wrapOverflowX: wrap ? getComputedStyle(wrap).overflowX : null,
        wrapScrollW: wrap?.scrollWidth, wrapClientW: wrap?.clientWidth,
        offenders: [...document.querySelectorAll('main *')].filter(el => {
          const r = el.getBoundingClientRect();
          return r.right > document.documentElement.clientWidth + 1 && r.width > 0;
        }).slice(0, 12).map(el => ({ tag: el.tagName, cls: String(el.className).slice(0, 80), right: Math.round(el.getBoundingClientRect().right), w: Math.round(el.getBoundingClientRect().width) })),
      };
    });
    console.log(`\n=== ${label} ${route}`);
    console.log('before upload:', JSON.stringify(empty));
    console.log('after upload:', JSON.stringify(state, null, 1));
    await page.screenshot({ path: `.scratch/pdf-audit/pdf-page-dimensions/layout-${label}-${route.includes('/app/') ? 'app' : 'landing'}.png`, fullPage: true });
    await page.close();
  }
}
console.log('\nLOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
