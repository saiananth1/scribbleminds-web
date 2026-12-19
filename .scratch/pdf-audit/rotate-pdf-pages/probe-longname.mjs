// Long filename + stored-rotation mobile layout probe.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const OUT = path.resolve('.scratch/pdf-audit/rotate-pdf-pages');
const CORPUS = path.resolve('.scratch/pdf-edge-corpus/files');
const WS = '[data-pdf-workspace="rotate"]';
const longName = `${'a-very-long-scanned-document-name-'.repeat(6)}final.pdf`;
const longPath = path.join(OUT, 'fixtures', longName);
fs.mkdirSync(path.dirname(longPath), { recursive: true });
fs.copyFileSync(path.join(CORPUS, 'simple-3p.pdf'), longPath);

const browser = await chromium.launch();
for (const [label, route, viewport] of [
  ['mobile-public-longname', '/pdf-tools/rotate-pdf-pages/', { width: 390, height: 844 }],
  ['mobile-app-longname', '/app/rotate-pdf-pages/', { width: 390, height: 844 }],
]) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
  await page.locator(`${WS} [data-picker]`).setInputFiles(longPath);
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    const list = ws.querySelector('[data-list]');
    const error = ws.querySelector('[data-error]');
    return (list && list.children.length > 0) || (error && error.textContent.trim());
  }, WS, { timeout: 90000 });
  await page.locator(`${WS} [data-select-all]`).click();
  await page.locator(`${WS} [data-rotate="90"]`).click();
  await page.locator(`${WS} [data-run]`).click();
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    const results = ws.querySelector('[data-results]');
    const error = ws.querySelector('[data-error]');
    return (!results.hidden && ws.querySelectorAll('[data-downloads] a').length > 0) || (error && error.textContent.trim());
  }, WS, { timeout: 120000 });
  const layout = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  console.log(label, JSON.stringify(layout), 'error:', await page.locator(`${WS} [data-error]`).textContent());
  if (layout.scrollWidth > layout.innerWidth + 1) {
    await page.screenshot({ path: path.join(OUT, `bug-${label}.png`) });
  }
  await context.close();
}
await browser.close();
