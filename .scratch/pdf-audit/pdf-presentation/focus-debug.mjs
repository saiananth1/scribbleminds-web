import { chromium } from 'playwright';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-presentation/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(600);
await page.setInputFiles('input[data-file]', '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(2000);
await page.evaluate(() => {
  window.__focusLog = [];
  const snap = (where) => window.__focusLog.push({ where, active: document.activeElement?.tagName + '#' + (document.activeElement?.id || document.activeElement?.className || ''), fs: document.fullscreenElement?.id || null });
  document.addEventListener('click', () => snap('click-capture'), true);
  document.addEventListener('fullscreenchange', () => snap('fullscreenchange'));
  document.addEventListener('keydown', (e) => window.__focusLog.push({ key: e.key, target: e.target?.tagName }), true);
  snap('before-click');
});
await page.click('[data-action="fullscreen"]');
await page.waitForTimeout(1000);
const r = await page.evaluate(() => ({ log: window.__focusLog, active: document.activeElement?.tagName }));
console.log(JSON.stringify(r, null, 2));
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(400);
console.log('scroll after ArrowRight:', await page.evaluate(() => document.querySelector('[data-stage]').scrollTop));

// compare: click the stage first (normal user might), then key
await page.evaluate(() => document.querySelector('[data-stage]').click());
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(400);
console.log('scroll after stage click + ArrowRight:', await page.evaluate(() => document.querySelector('[data-stage]').scrollTop));
await browser.close();
