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

async function scenario(label, clicks) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text().slice(0, 200)}`); });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  for (const c of clicks) await page.locator(c).click();
  await page.waitForTimeout(3500);
  console.log(`${label}: zoom=${await page.locator('.preview-zoom-label').innerText()} errors=${JSON.stringify(errors)} canvases=${JSON.stringify(await canvasStats(page))}`);
  await page.close();
}

await scenario('rapid-plus-x5', ['[data-zoom-in]', '[data-zoom-in]', '[data-zoom-in]', '[data-zoom-in]', '[data-zoom-in]']);
await scenario('rapid-mixed', ['[data-zoom-in]', '[data-zoom-out]', '[data-zoom-fit]', '[data-zoom-in]', '[data-zoom-out]']);
await scenario('single-plus', ['[data-zoom-in]']);
await browser.close();
