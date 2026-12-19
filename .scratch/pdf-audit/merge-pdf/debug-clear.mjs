import { chromium } from 'playwright';
import { BASE, fixture, watch } from './lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
watch(page, errors);
await page.goto(BASE + '/pdf-tools/merge-pdf/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDFs', exact: true }).click()]);
await chooser.setFiles([fixture('one-page.pdf')]);
await page.waitForFunction(() => /(?:\d+ pages?)$/.test(document.querySelector('[data-merge-caption]')?.textContent || ''));
const state = await page.evaluate(() => {
  const el = document.querySelector('[data-clear]');
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return {
    hidden: el.hidden,
    display: cs.display,
    visibility: cs.visibility,
    opacity: cs.opacity,
    rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    parentHidden: [...(function* () { let p = el.parentElement; while (p) { yield [p.tagName, p.className, getComputedStyle(p).display]; p = p.parentElement; } })()],
    files: document.querySelectorAll('ol[data-list] > li:not(.pdf-add-card-item)').length,
  };
});
console.log(JSON.stringify(state, null, 2));
await page.screenshot({ path: 'shots/debug-clear.png', fullPage: true });
await browser.close();
