import { chromium } from '@playwright/test';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

for (const route of ['/pdf-tools/organize-pdf/', '/app/organize-pdf/']) {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  const btn = page.getByRole('button', { name: 'Choose PDF', exact: true });
  await btn.waitFor();
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Choose PDF');
    return b && !b.disabled;
  });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
  await chooser.setFiles(path.join(CORPUS, 'twelve-pages.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12);
  await page.getByRole('button', { name: 'Preview page 4' }).click();
  await page.waitForTimeout(800);
  const state = await page.evaluate(() => ({
    current: document.querySelector('[data-list] > li[data-current]')?.textContent.trim().slice(0, 30),
    sheet: document.querySelector('[data-sheet]')?.getAttribute('aria-label'),
  }));
  console.log(route, JSON.stringify(state));
  const name = route.startsWith('/app') ? 'preview-wrong-page-app.png' : 'preview-wrong-page.png';
  await page.screenshot({ path: path.join(OUT, 'shots', name), fullPage: false });
}
await browser.close();
