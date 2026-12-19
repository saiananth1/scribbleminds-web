import { chromium } from '@playwright/test';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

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

let mismatches = 0;
let total = 0;
for (let round = 0; round < 3; round += 1) {
  for (const target of [2, 3, 4, 5, 7, 9, 11]) {
    await load('twelve-pages.pdf');
    await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
    await page.getByRole('button', { name: `Preview page ${target}` }).click();
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => ({
      current: document.querySelector('[data-list] > li[data-current]')?.textContent.trim().slice(0, 30),
      sheet: document.querySelector('[data-sheet]')?.getAttribute('aria-label'),
      status: document.querySelector('[data-preview-status]')?.textContent,
    }));
    total += 1;
    const shown = Number(/Page (\d+)/.exec(state.sheet ?? '')?.[1]);
    if (shown !== target) {
      mismatches += 1;
      console.log(`MISMATCH round ${round} clicked ${target} -> sheet ${state.sheet} current ${state.current} status ${state.status}`);
    }
  }
}
console.log(`mismatches ${mismatches}/${total}`);
await browser.close();
