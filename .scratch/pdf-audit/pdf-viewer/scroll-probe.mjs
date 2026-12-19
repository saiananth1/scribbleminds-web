import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = path.resolve(here, '../../../.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4361/app/pdf-viewer/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await page.locator('input[type=file]').first().setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.waitForSelector('[data-stage] canvas', { timeout: 45000 });
  const info = await page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    const chain = [];
    for (let el = stage; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (/(auto|scroll|hidden|clip)/.test(style.overflowY) || el === document.body || el === document.documentElement) {
        chain.push({
          el: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ').slice(0, 2).join('.') : '') + (el.id ? '#' + el.id : ''),
          overflowY: style.overflowY,
          clientH: el.clientHeight,
          scrollH: el.scrollHeight,
          scrollTop: el.scrollTop,
        });
      }
    }
    return {
      scrollingElement: document.scrollingElement?.tagName,
      docScrollH: document.documentElement.scrollHeight,
      bodyScrollH: document.body.scrollHeight,
      innerH: window.innerHeight,
      stageRect: stage.getBoundingClientRect().toJSON(),
      chain,
    };
  });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({
    scrollY: window.scrollY,
    current: document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index'),
    sheets: [...document.querySelectorAll('[data-stage] [data-page-index]')].map((el) => {
      const rect = el.getBoundingClientRect();
      return { i: el.dataset.pageIndex, top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
    }),
    line: window.innerHeight * 0.45,
  }));
  console.log(label, JSON.stringify(info, null, 1));
  console.log(label, 'after window scroll:', JSON.stringify(after));
  await context.close();
}
await browser.close();
