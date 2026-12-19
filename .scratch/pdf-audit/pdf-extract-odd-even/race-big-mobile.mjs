import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

async function canvasStats(page) {
  return page.evaluate(() => [...document.querySelectorAll('canvas')].map((c, i) => {
    const ctx = c.getContext('2d');
    if (!ctx || !c.width || !c.height) return { i, w: c.width, h: c.height, nonWhite: -1 };
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let nonWhite = 0;
    for (let p = 0; p < data.length; p += 16) if (data[p] < 245 || data[p + 1] < 245 || data[p + 2] < 245) nonWhite++;
    return { i, w: c.width, h: c.height, nonWhite };
  }));
}

for (let attempt = 1; attempt <= 2; attempt++) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'sixty-pages.pdf'));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  await page.locator('[data-zoom-in]').click();
  await page.waitForTimeout(400); // partial render of 60 pages in flight
  const fcPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const fc = await fcPromise;
  await fc.setFiles(path.join(corpus, 'twelve-pages.pdf'));
  await page.waitForTimeout(4000);
  const stats = await canvasStats(page);
  console.log(`attempt ${attempt}: errors=${JSON.stringify(errors)} canvases=${stats.length} blanks=${stats.filter((s) => s.nonWhite === 0).length} meta=${await page.locator('.converter-preview-meta').innerText()}`);
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-extract-odd-even/race-mobile-${attempt}.png`, fullPage: true });
  await page.close();
}
await browser.close();
