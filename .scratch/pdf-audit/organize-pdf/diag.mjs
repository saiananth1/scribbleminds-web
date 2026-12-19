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

// ---- A: drag stability on twelve-pages ----
await load('twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
await page.waitForFunction(() => [...document.querySelectorAll('[data-list] > li')].every((li) => li.querySelector('canvas')));
for (let attempt = 1; attempt <= 3; attempt += 1) {
  await page.reload();
  await load('twelve-pages.pdf');
  await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-list] > li')].every((li) => li.querySelector('canvas')));
  const rows = page.locator('[data-list] > li');
  const before = await caps();
  await rows.nth(11).dragTo(rows.nth(0));
  const after = await caps();
  console.log(`A attempt ${attempt}: before[0]=${before[0]} before[11]=${before[11]} -> after[0]=${after[0]} after[1]=${after[1]}`);
}

// ---- B: preview page 4 ----
await load('twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
await page.getByRole('button', { name: 'Preview page 4' }).click();
for (let i = 0; i < 10; i += 1) {
  const snapshot = await page.evaluate(() => ({
    current: document.querySelector('[data-list] > li[data-current]')?.textContent.trim().slice(0, 40),
    sheet: document.querySelector('[data-sheet]')?.getAttribute('aria-label'),
    status: document.querySelector('[data-preview-status]')?.textContent,
    scrollTop: document.querySelector('[data-stage]')?.scrollTop,
  }));
  console.log('B', i, JSON.stringify(snapshot));
  await page.waitForTimeout(200);
}

// ---- C: clear button visibility ----
await load('simple-3p.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 3);
const clearInfo = await page.evaluate(() => {
  const b = document.querySelector('[data-clear]');
  if (!b) return { missing: true };
  const r = b.getBoundingClientRect();
  const chain = [];
  for (let el = b; el; el = el.parentElement) {
    const s = getComputedStyle(el);
    chain.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(/\s+/).join('.') : ''} display=${s.display} visibility=${s.visibility} hiddenAttr=${el.hasAttribute('hidden')}`);
    if (chain.length > 6) break;
  }
  return { hidden: b.hidden, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, chain };
});
console.log('C', JSON.stringify(clearInfo, null, 2));

await browser.close();
