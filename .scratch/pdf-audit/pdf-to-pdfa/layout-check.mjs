// Layout + DOM sanity for pdf-to-pdfa at desktop and mobile, no conversion.
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const routes = ['/app/pdf-to-pdfa/', '/pdf-tools/pdf-to-pdfa/'];
const viewports = [{ width: 1440, height: 1000 }, { width: 390, height: 844 }];
const browser = await chromium.launch();
const problems = [];
for (const route of routes) {
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    const res = await page.goto(BASE + route, { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      offenders: [...document.querySelectorAll('body *')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
      }).slice(0, 6).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(el.getBoundingClientRect().right)}`),
    }));
    if (overflow.scrollWidth > overflow.innerWidth) problems.push(`${route} @${vp.width}: horizontal overflow ${overflow.scrollWidth}>${overflow.innerWidth} ${overflow.offenders.join(', ')}`);
    for (const e of errors) problems.push(`${route} @${vp.width}: ${e}`);
    console.log(`${route} @${vp.width} status=${res?.status()} scrollWidth=${overflow.scrollWidth} innerWidth=${overflow.innerWidth} errors=${errors.length}`);
    await page.screenshot({ path: new URL(`./layout-${route.replaceAll('/', '_')}-${vp.width}.png`, import.meta.url).pathname, fullPage: true });
    await page.close();
  }
}
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'CLEAN');
