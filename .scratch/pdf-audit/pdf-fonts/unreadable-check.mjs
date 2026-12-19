// Compare preview-area messaging for unreadable inputs.
import { chromium } from 'playwright';
import path from 'node:path';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
for (const file of ['protected.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf']) {
  await page.goto('http://127.0.0.1:4361/app/pdf-fonts/', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').waitFor({ state: 'attached' });
  await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, file));
  await page.waitForTimeout(2500);
  const out = await page.evaluate(() => ({
    preview: document.querySelector('[data-wb-preview]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    stageText: document.querySelector('.converter-panel')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 400) ?? '',
    meta: (() => { const e = document.querySelector('[data-wb-meta]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
    err: (() => { const e = document.querySelector('[data-wb-error]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
    status: document.querySelector('[data-wb-status]')?.textContent?.trim() ?? '',
  }));
  console.log(file, '=>', JSON.stringify(out));
}
await ctx.close();
await browser.close();
