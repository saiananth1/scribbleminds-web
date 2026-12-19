import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
fs.mkdirSync(path.join(scratch, 'downloads'), { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
const rec = (k, v) => console.log(k, '=', JSON.stringify(v));

await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
await page.setInputFiles('[data-picker]', path.join(fixtures, 'multi-field.pdf'));
await page.waitForSelector('[data-workspace]:not([hidden])');
await page.locator('[data-fields] input').first().fill('Mobile value');
await page.locator('[data-fields] input[type=checkbox]').check();
await page.locator('[data-fields] select').nth(0).selectOption('Blue');
await page.evaluate(() => window.scrollTo(0, 400));
await page.click('[data-save]');
await page.waitForSelector('[data-result]:not([hidden])');
await page.waitForTimeout(1000);

const layout = await page.evaluate(() => {
  const r = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), width: Math.round(b.width), display: getComputedStyle(el).display };
  };
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    result: r('[data-result]'),
    download: r('[data-download]'),
    startOver: r('[data-start-over]'),
    exportTrigger: r('.compress-export button'),
    printBtn: r('[aria-label^="Print result"]'),
    saveActions: r('.fill-actions'),
    summary: document.querySelector('[data-summary]')?.textContent,
  };
});
rec('result layout', layout);
await page.screenshot({ path: path.join(scratch, 'shots', 'mobile-result.png'), fullPage: true });

// Export As menu open
await page.click('.compress-export button');
const menu = await page.evaluate(() => {
  const el = document.querySelector('[data-compress-export-menu]');
  const b = el.getBoundingClientRect();
  return { hidden: el.hidden, top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), viewport: { w: window.innerWidth, h: window.innerHeight } };
});
rec('export menu opened', menu);
await page.screenshot({ path: path.join(scratch, 'shots', 'mobile-export-menu.png') });
// close via Escape
await page.keyboard.press('Escape');
rec('export menu hidden after Esc', await page.locator('[data-compress-export-menu]').isHidden());

// download on mobile
const dl = page.waitForEvent('download');
await page.click('[data-download]');
const download = await dl;
await download.saveAs(path.join(scratch, 'downloads', 'mobile-filled.pdf'));
rec('mobile download filename', download.suggestedFilename());

console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
