import { chromium } from '@playwright/test';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));

async function load(name) {
  await page.goto(BASE + '/pdf-tools/organize-pdf/', { waitUntil: 'domcontentloaded' });
  const btn = page.getByRole('button', { name: 'Choose PDF', exact: true });
  await btn.waitFor();
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Choose PDF');
    return b && !b.disabled;
  });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
  await chooser.setFiles(path.join(CORPUS, name));
}
const caps = () => page.$$eval('[data-list] > li', (rows) => rows.map((r) => {
  const c = [...r.children].find((el) => el.tagName === 'SPAN' && !el.hasAttribute('data-grip'));
  return c ? c.textContent.trim() : '';
}));

// ---------- Drag with real-ish mouse steps ----------
await load('twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
await page.waitForFunction(() => [...document.querySelectorAll('[data-list] > li')].every((li) => li.querySelector('canvas')));
await page.evaluate(() => {
  window.__drag = [];
  document.addEventListener('dragstart', (e) => {
    const row = e.target.closest?.('li');
    const cap = row ? [...row.children].find((el) => el.tagName === 'SPAN' && !el.hasAttribute('data-grip'))?.textContent : null;
    window.__drag.push({ type: 'dragstart', cap, x: e.clientX, y: e.clientY });
  }, true);
  document.addEventListener('drop', (e) => {
    const row = e.target.closest?.('li');
    const cap = row ? [...row.children].find((el) => el.tagName === 'SPAN' && !el.hasAttribute('data-grip'))?.textContent : null;
    window.__drag.push({ type: 'drop', cap, x: e.clientX, y: e.clientY });
  }, true);
});
const src = await page.locator('[data-list] > li').nth(11).boundingBox();
const dst = await page.locator('[data-list] > li').nth(0).boundingBox();
console.log('src box', src, 'dst box', dst);
await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
await page.mouse.down();
// small moves to start the drag while still over the source
for (let i = 1; i <= 5; i += 1) await page.mouse.move(src.x + src.width / 2 + i, src.y + src.height / 2 + i);
const steps = 20;
for (let i = 1; i <= steps; i += 1) {
  await page.mouse.move(
    src.x + (dst.x - src.x) * (i / steps) + src.width / 2,
    src.y + (dst.y - src.y) * (i / steps) + src.height / 2,
  );
}
await page.mouse.move(dst.x + dst.width / 2, dst.y + dst.height / 2);
await page.mouse.up();
await page.waitForTimeout(300);
console.log('drag events', JSON.stringify(await page.evaluate(() => window.__drag)));
console.log('caps after manual drag', JSON.stringify((await caps()).slice(0, 3)));

// ---------- Preview page 4 trace ----------
await load('twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
await page.evaluate(() => {
  window.__trace = [];
  const t = () => ({
    t: Math.round(performance.now()),
    current: document.querySelector('[data-list] > li[data-current]')?.textContent.trim().slice(0, 30),
    sheet: document.querySelector('[data-sheet]')?.getAttribute('aria-label'),
    stageTop: document.querySelector('[data-stage]')?.scrollTop,
    winY: window.scrollY,
  });
  new MutationObserver(() => window.__trace.push(t())).observe(document.querySelector('[data-list]'), { subtree: true, attributes: true, attributeFilter: ['data-current', 'data-sheet'] });
  window.__pos = () => [...document.querySelectorAll('[data-stage] [data-page-index]')].map((sheet) => {
    const r = sheet.getBoundingClientRect();
    return { label: sheet.getAttribute('aria-label'), top: Math.round(r.top), bottom: Math.round(r.bottom) };
  });
});
await page.getByRole('button', { name: 'Preview page 4' }).click();
await page.waitForTimeout(1000);
console.log('trace', JSON.stringify(await page.evaluate(() => window.__trace), null, 1));
console.log('sheet positions', JSON.stringify(await page.evaluate(() => window.__pos()), null, 1));
console.log('45% line', await page.evaluate(() => Math.round(window.innerHeight * 0.45)));

await browser.close();
