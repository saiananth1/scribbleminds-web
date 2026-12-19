import { chromium } from '@playwright/test';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 2000 } });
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

// ---- adjacent drags at tall viewport ----
await load('twelve-pages.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
await page.waitForFunction(() => [...document.querySelectorAll('[data-list] > li')].every((li) => li.querySelector('canvas')));
const rows = page.locator('[data-list] > li');
console.log('row1 box', await rows.nth(0).boundingBox());
console.log('row2 box', await rows.nth(1).boundingBox());
await rows.nth(0).dragTo(rows.nth(2));
console.log('drag row1 -> row3:', JSON.stringify((await caps()).slice(0, 4)));
await rows.nth(2).dragTo(rows.nth(0));
console.log('drag row3 -> row1:', JSON.stringify((await caps()).slice(0, 4)));

// ---- preview across pages ----
for (const target of [2, 4, 7, 11]) {
  await load('twelve-pages.pdf');
  await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
  await page.getByRole('button', { name: `Preview page ${target}` }).click();
  await page.waitForTimeout(800);
  const state = await page.evaluate(() => ({
    current: document.querySelector('[data-list] > li[data-current]')?.textContent.trim().slice(0, 30),
    sheet: document.querySelector('[data-sheet]')?.getAttribute('aria-label'),
    status: document.querySelector('[data-preview-status]')?.textContent,
  }));
  console.log(`preview page ${target} ->`, JSON.stringify(state));
}

// ---- preview on an 8-page PDF (drawer already visible) ----
await page.goto(BASE + '/pdf-tools/organize-pdf/', { waitUntil: 'domcontentloaded' });
await browser.close();
