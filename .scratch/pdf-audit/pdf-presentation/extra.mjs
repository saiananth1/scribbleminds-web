import { chromium } from 'playwright';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-presentation';
const browser = await chromium.launch();
const report = {};

// ---- Mobile layout ----
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: false });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + String(e).slice(0, 300)));
  await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.setInputFiles('input[data-file]', join(CORPUS, 'twelve-pages.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 2, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  report.mobile = await page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    const panel = document.querySelector('.pres-panel');
    const fsBtn = document.querySelector('[data-action="fullscreen"]');
    const r = el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
    return {
      viewport: { w: innerWidth, h: innerHeight },
      docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      bodyOverflowX: document.body.scrollWidth - innerWidth,
      stage: r(stage),
      panel: r(panel),
      fullscreenBtn: r(fsBtn),
      btnInViewport: r(fsBtn).right <= innerWidth && r(fsBtn).x >= 0,
      counter: document.querySelector('[data-counter]').textContent,
      stageClientW: stage.clientWidth,
      canvasW: document.querySelector('.pres-slide-figure canvas')?.width,
    };
  });
  await page.screenshot({ path: join(OUT, 'mobile-loaded.png'), fullPage: false });
  // scroll to bottom of page to see panel/controls
  await page.evaluate(() => document.querySelector('.pres-panel')?.scrollIntoView());
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, 'mobile-panel.png'), fullPage: false });

  // fullscreen on mobile viewport
  await page.click('[data-action="fullscreen"]');
  await page.waitForTimeout(700);
  report.mobileFullscreen = await page.evaluate(() => ({
    fs: document.fullscreenElement?.id || document.fullscreenElement?.tagName || null,
    active: document.activeElement?.tagName,
    stageOverflowY: getComputedStyle(document.querySelector('[data-stage]')).overflowY,
  }));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  report.mobileFullscreen.afterArrow = await page.evaluate(() => document.querySelector('[data-stage]').scrollTop);
  await page.screenshot({ path: join(OUT, 'mobile-fullscreen.png') });
  await page.keyboard.press('Escape');
  report.mobileErrors = errors;
  await context.close();
}

// ---- Error after success (stale workspace) ----
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.setInputFiles('input[data-file]', join(CORPUS, 'simple-3p.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => ({
    counter: document.querySelector('[data-counter]').textContent,
    filename: document.querySelector('[data-pres-filename]').textContent,
    figures: document.querySelectorAll('.pres-slide-figure').length,
    canvas: document.querySelectorAll('.pres-slide-figure canvas').length,
    status: document.querySelector('[data-status]').textContent,
  }));
  await page.setInputFiles('input[data-file]', join(CORPUS, 'corrupt.pdf'));
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => ({
    counter: document.querySelector('[data-counter]').textContent,
    filename: document.querySelector('[data-pres-filename]').textContent,
    figures: document.querySelectorAll('.pres-slide-figure').length,
    canvas: document.querySelectorAll('.pres-slide-figure canvas').length,
    stageChildren: document.querySelector('[data-stage]').children.length,
    status: document.querySelector('[data-status]').textContent,
    dropHidden: document.querySelector('.studio-drop').hidden,
    workspaceHidden: document.querySelector('[data-pres-workspace]').hidden,
  }));
  await page.screenshot({ path: join(OUT, 'error-after-success.png') });
  report.errorAfterSuccess = { before, after };
  await context.close();
}

// ---- Same file twice after error ----
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.setInputFiles('input[data-file]', join(CORPUS, 'corrupt.pdf'));
  await page.waitForTimeout(3000);
  const s1 = await page.evaluate(() => document.querySelector('[data-drop-status]').textContent);
  await page.setInputFiles('input[data-file]', join(CORPUS, 'corrupt.pdf'));
  await page.waitForTimeout(3000);
  const s2 = await page.evaluate(() => document.querySelector('[data-drop-status]').textContent);
  report.sameFileTwice = { s1, s2 };
  await context.close();
}

writeFileSync(join(OUT, 'extra-results.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
