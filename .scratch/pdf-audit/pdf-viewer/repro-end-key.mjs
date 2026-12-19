// Repro: instant jump to document end on a narrow viewport leaves the current-page
// indicator stale because no sheet intersects the scroll-spy line at the bottom.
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
  await page.locator('input[type=file]').first().setInputFiles(path.join(corpus, 'twelve-pages.pdf'));
  await page.waitForSelector('[data-stage] canvas', { timeout: 45000 });
  const read = () => page.evaluate(() => ({
    current: document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index'),
    pages: document.querySelector('[data-viewer-pages]')?.textContent?.trim(),
    scrollY: Math.round(window.scrollY),
    maxScroll: Math.round(document.documentElement.scrollHeight - window.innerHeight),
    activeThumb: document.querySelector('[data-list] li[data-current]')?.textContent?.trim().slice(0, 40),
    line: Math.round(window.innerHeight * 0.45),
    lastSheet: (() => {
      const sheets = [...document.querySelectorAll('[data-stage] [data-page-index]')];
      const last = sheets.at(-1);
      const rect = last?.getBoundingClientRect();
      return rect ? { index: last.dataset.pageIndex, top: Math.round(rect.top), bottom: Math.round(rect.bottom) } : null;
    })(),
  }));
  console.log(label, 'initial', JSON.stringify(await read()));
  // Keyboard End on the focusable preview region: instant jump to the bottom.
  await page.locator('[data-stage]').focus();
  await page.keyboard.press('End');
  await page.waitForTimeout(900);
  const afterEnd = await read();
  console.log(label, 'after End', JSON.stringify(afterEnd));
  if (label === 'mobile') {
    await page.screenshot({ path: path.join(here, 'shots', 'repro-end-key-mobile-twelve-pages.png') });
  }
  // PageDown repeatedly: the indicator updates while sheets cross the line.
  await page.keyboard.press('Home');
  await page.waitForTimeout(500);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('PageDown'); await page.waitForTimeout(400); }
  console.log(label, 'after 4x PageDown', JSON.stringify(await read()));
  await context.close();
}
await browser.close();
