import { chromium } from 'playwright';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(400);
await page.setInputFiles('input[data-file]', join(CORPUS, 'twelve-pages.pdf'));
await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });
await page.click('[data-action="fullscreen"]');
await page.waitForTimeout(600);
console.log('active after fs:', await page.evaluate(() => document.activeElement?.tagName));
const log = [];
const st = () => page.evaluate(() => Math.round(document.querySelector('[data-stage]').scrollTop));
log.push(['start', await st()]);
for (const key of ['Space', 'ArrowDown', 'PageDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'PageUp']) {
  await page.keyboard.press(key);
  await page.waitForTimeout(450);
  log.push([key, await st()]);
}
// focus stage and repeat a couple
await page.evaluate(() => document.querySelector('[data-stage]').focus());
log.push(['focused', await st()]);
for (const key of ['ArrowRight', 'Space', 'ArrowLeft', 'Home', 'End']) {
  await page.keyboard.press(key);
  await page.waitForTimeout(450);
  log.push([key + ' (focused)', await st()]);
}
console.log(log);
await context.close();
await browser.close();
