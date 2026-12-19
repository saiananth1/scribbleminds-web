import { chromium } from 'playwright';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-presentation';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + String(e).slice(0, 300)));
await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
await page.setInputFiles('input[data-file]', join(CORPUS, 'twelve-pages.pdf'));
await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });
await page.waitForTimeout(800);

const measurements = {};
measurements.layout = await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  const fig = document.querySelector('.pres-slide-figure canvas');
  return {
    stageW: stage.clientWidth, stageH: stage.clientHeight,
    stageScrollH: stage.scrollHeight, stageScrollW: stage.scrollWidth,
    slideCanvasW: fig?.width, slideCanvasH: fig?.height,
    counter: document.querySelector('[data-counter]').textContent,
  };
});

// Scroll stage to slide 5 and see counter + visible slide
await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  const figs = [...document.querySelectorAll('.pres-slide-figure')];
  stage.scrollTop = figs[4].offsetTop - stage.offsetTop;
});
await page.waitForTimeout(500);
measurements.afterScroll = await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  const figs = [...document.querySelectorAll('.pres-slide-figure')];
  const stageRect = stage.getBoundingClientRect();
  let topSlide = null;
  for (const f of figs) {
    const r = f.getBoundingClientRect();
    if (r.bottom > stageRect.top + 20) { topSlide = f.dataset.slideNumber; break; }
  }
  return { counter: document.querySelector('[data-counter]').textContent, scrollTop: stage.scrollTop, topSlide };
});

// Fullscreen
await page.click('[data-action="fullscreen"]');
await page.waitForTimeout(800);
measurements.fullscreenEntered = await page.evaluate(() => ({
  fullscreenElement: document.fullscreenElement?.id || document.fullscreenElement?.tagName || null,
  stageIsFullscreen: document.fullscreenElement === document.querySelector('[data-stage]'),
}));

async function keyState() {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    const figs = [...document.querySelectorAll('.pres-slide-figure')];
    const stageRect = stage.getBoundingClientRect();
    let topSlide = null;
    for (const f of figs) {
      const r = f.getBoundingClientRect();
      if (r.bottom > stageRect.top + 20) { topSlide = f.dataset.slideNumber; break; }
    }
    return { scrollTop: Math.round(stage.scrollTop), counter: document.querySelector('[data-counter]').textContent, topSlide, scrollH: stage.scrollHeight, clientH: stage.clientHeight };
  });
}
measurements.fsStart = await keyState();
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(600);
measurements.afterArrowRight = await keyState();
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(600);
measurements.afterArrowRight2 = await keyState();
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(600);
measurements.afterArrowLeft = await keyState();
await page.keyboard.press('End');
await page.waitForTimeout(800);
measurements.afterEnd = await keyState();
await page.keyboard.press('Home');
await page.waitForTimeout(800);
measurements.afterHome = await keyState();
await page.keyboard.press('PageDown');
await page.waitForTimeout(500);
measurements.afterPageDown = await keyState();
await page.screenshot({ path: join(OUT, 'fullscreen.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(800);
measurements.afterEscape = await page.evaluate(() => ({ fullscreenElement: document.fullscreenElement?.id || null }));

writeFileSync(join(OUT, 'nav-results.json'), JSON.stringify({ measurements, errors }, null, 2));
console.log(JSON.stringify({ measurements, errors }, null, 2));
await context.close();
await browser.close();
