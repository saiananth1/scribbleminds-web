// Check preview overlay number vs the actual page each rendered sheet represents.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const file of ['twelve-pages.pdf', 'sixty-pages.pdf']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${BASE}/app/number-pdf-pages/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${file}`);
  await page.waitForFunction(() => document.querySelectorAll('[data-generic-preview] .preview-paper').length > 1, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({
    pageCount: document.querySelector('[data-generic-preview] .preview-pages')?.dataset.pageCount,
    papers: [...document.querySelectorAll('[data-generic-preview] .preview-paper')].map((p, i) => ({
      index: i, pageNumber: p.dataset.pageNumber, text: p.querySelector('svg')?.textContent,
      transform: p.querySelector('svg text, svg g')?.getAttribute('transform'),
    })),
    live: document.querySelector('[data-number-live]')?.textContent,
  }));
  console.log(file, JSON.stringify(state, null, 1));
  await page.close();
}
await browser.close();
