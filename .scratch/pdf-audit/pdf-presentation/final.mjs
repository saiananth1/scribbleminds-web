import { chromium } from 'playwright';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-presentation';
const report = {};

// generate 501-page fixture
const big = await PDFDocument.create();
for (let i = 0; i < 501; i++) big.addPage([300, 300]);
const bigPath = join(OUT, 'over-limit-501.pdf');
writeFileSync(bigPath, await big.save());

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
await page.setInputFiles('input[data-file]', join(CORPUS, 'twelve-pages.pdf'));
await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });
await page.waitForTimeout(500);

report.beforeFullscreen = await page.evaluate(() => {
  const c = document.querySelector('.pres-slide-figure canvas');
  const stage = document.querySelector('[data-stage]');
  return { canvasW: c.width, canvasH: c.height, stageW: stage.clientWidth, dpr: devicePixelRatio };
});
// resize in normal mode: check whether rendered slides adapt
await page.setViewportSize({ width: 1000, height: 800 });
await page.waitForTimeout(1000);
report.afterResize = await page.evaluate(() => {
  const c = document.querySelector('.pres-slide-figure canvas');
  const stage = document.querySelector('[data-stage]');
  return { canvasW: c.width, canvasH: c.height, stageW: stage.clientWidth };
});
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(500);
await page.click('[data-action="fullscreen"]');
await page.waitForTimeout(800);
report.inFullscreen = await page.evaluate(() => {
  const c = document.querySelector('.pres-slide-figure canvas');
  const stage = document.querySelector('[data-stage]');
  return { canvasW: c.width, canvasH: c.height, stageW: stage.clientWidth, stageH: stage.clientHeight, active: document.activeElement?.tagName };
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
await page.setInputFiles('input[data-file]', join(CORPUS, 'twelve-pages.pdf'));
await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });

// over-limit file
await page.setInputFiles('input[data-file]', bigPath);
await page.waitForTimeout(4000);
report.overLimit = await page.evaluate(() => ({
  status: document.querySelector('[data-status]').textContent,
  dropStatus: document.querySelector('[data-drop-status]').textContent,
  workspaceHidden: document.querySelector('[data-pres-workspace]').hidden,
  counter: document.querySelector('[data-counter]').textContent,
  figures: document.querySelectorAll('.pres-slide-figure').length,
}));
await page.screenshot({ path: join(OUT, 'over-limit.png') });

// upload again button behaviour
// reload to clean state
await page.goto(`${BASE}/app/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(400);
await page.setInputFiles('input[data-file]', join(CORPUS, 'simple-3p.pdf'));
await page.waitForFunction(() => document.querySelectorAll('.pres-slide-figure canvas').length >= 3, null, { timeout: 20000 });
const uploadAgainVisible = await page.isVisible('[data-upload-again]');
report.uploadAgain = { uploadAgainVisible };
// app reset button if present
report.appResetPresent = await page.evaluate(() => !!document.querySelector('[data-app-reset]'));

writeFileSync(join(OUT, 'final-results.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await context.close();
await browser.close();
