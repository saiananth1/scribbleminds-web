import { chromium } from 'playwright';
import path from 'node:path';
import { BASE, SHOTS, fixture } from './lib.mjs';

const browser = await chromium.launch();
for (const route of ['/pdf-tools/merge-pdf/', '/app/merge-pdf/']) {
  for (const vp of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDFs', exact: true }).click()]);
    await chooser.setFiles([fixture('simple-3p.pdf')]);
    await page.waitForFunction(() => /(?:\d+ pages?)$/.test(document.querySelector('[data-merge-caption]')?.textContent || ''));
    const state = await page.evaluate(() => {
      const clear = document.querySelector('[data-clear]');
      const hero = clear.closest('.hero-controls');
      return {
        clearHiddenAttr: clear.hidden,
        clearVisibleBox: clear.getBoundingClientRect().width + 'x' + clear.getBoundingClientRect().height,
        heroDisplay: getComputedStyle(hero).display,
        hasResetTool: !!document.querySelector('[data-app-reset]') && getComputedStyle(document.querySelector('[data-app-reset]')).display !== 'none',
      };
    });
    console.log(route, vp.width, JSON.stringify(state));
    await page.screenshot({ path: path.join(SHOTS, `clear-unreachable-${route.includes('/app/') ? 'app' : 'landing'}-${vp.width}.png`), fullPage: true });
    await context.close();
  }
}
await browser.close();
