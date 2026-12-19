import { chromium } from '@playwright/test';
const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[data-wb-file]', `${CORPUS}/protected.pdf`);
await page.waitForSelector('[data-wb-error]:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(1000);
const st = await page.evaluate(() => ({
  error: document.querySelector('[data-wb-error]')?.textContent,
  status: document.querySelector('[data-wb-status]')?.textContent,
  preview: document.querySelector('[data-wb-preview]')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 300),
  ariaInvalid: document.querySelector('[data-wb-field]')?.getAttribute('aria-invalid'),
}));
console.log(JSON.stringify(st, null, 2));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-word-counter/protected-error.png', fullPage: false });
await browser.close();
