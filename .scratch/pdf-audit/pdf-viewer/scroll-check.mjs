// Scroll-spy check: the document scrolls in the window (stage grows with content).
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = path.resolve(here, '../../../.scratch/pdf-edge-corpus/files');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4361';

const browser = await chromium.launch();
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  for (const fixture of ['simple-3p.pdf', 'twelve-pages.pdf']) {
    await page.goto(BASE + '/app/pdf-viewer/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type=file]', { state: 'attached' });
    await page.locator('input[type=file]').first().setInputFiles(path.join(corpus, fixture));
    await page.waitForSelector('[data-stage] canvas', { timeout: 45000 });
    const read = () => page.evaluate(() => ({
      current: document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index'),
      pages: document.querySelector('[data-viewer-pages]')?.textContent?.trim(),
      scrollY: Math.round(window.scrollY),
    }));
    const initial = await read();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(900);
    const atEnd = await read();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(700);
    const backTop = await read();
    // mouse wheel path
    await page.mouse.move(700, 600);
    await page.mouse.wheel(0, 1400);
    await page.waitForTimeout(900);
    const afterWheel = await read();
    console.log(label, fixture, JSON.stringify({ initial, atEnd, backTop, afterWheel }));
  }
  console.log(label, 'errors:', JSON.stringify(errors));
  await context.close();
}
await browser.close();
