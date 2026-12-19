import { chromium } from 'playwright';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
await page.setInputFiles('input[data-file]', join(CORPUS, 'twelve-pages.pdf'));
await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });
await page.waitForTimeout(500);

await page.evaluate(() => {
  window.__keys = [];
  document.addEventListener('keydown', e => window.__keys.push({ key: e.key, target: e.target?.tagName + '#' + (e.target?.id || e.target?.className || ''), defaultPrevented: e.defaultPrevented }), true);
});

await page.click('[data-action="fullscreen"]');
await page.waitForTimeout(800);
console.log('before focus:', await page.evaluate(() => ({ active: document.activeElement?.tagName + '#' + (document.activeElement?.id || document.activeElement?.className), fs: document.fullscreenElement?.id })));

await page.keyboard.press('ArrowRight');
await page.waitForTimeout(400);
console.log('after ArrowRight:', await page.evaluate(() => ({ keys: window.__keys, active: document.activeElement?.tagName, scrollTop: document.querySelector('[data-stage]').scrollTop })));

// Manually scroll stage to prove it is scrollable
console.log('manual scroll:', await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  stage.scrollBy({ top: 900 });
  return { scrollTop: stage.scrollTop, scrollH: stage.scrollHeight, clientH: stage.clientHeight, overflowY: getComputedStyle(stage).overflowY };
}));

// Focus stage then press key
await page.evaluate(() => document.querySelector('[data-stage]').focus());
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(400);
console.log('after focus+ArrowRight:', await page.evaluate(() => ({ keys: window.__keys, active: document.activeElement?.tagName, scrollTop: document.querySelector('[data-stage]').scrollTop })));

await page.keyboard.press('End');
await page.waitForTimeout(600);
console.log('after End:', await page.evaluate(() => ({ keys: window.__keys.slice(-3), scrollTop: document.querySelector('[data-stage]').scrollTop })));

await context.close();
await browser.close();
