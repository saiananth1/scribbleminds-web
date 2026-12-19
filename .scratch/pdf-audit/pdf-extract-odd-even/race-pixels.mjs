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
    for (let p = 0; p < data.length; p += 16) { // sample every 4th pixel
      if (data[p] < 245 || data[p + 1] < 245 || data[p + 2] < 245) nonWhite++;
    }
    return { i, w: c.width, h: c.height, nonWhite };
  }));
}

async function run(label, { zoom = false, replace = null }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(1000);
  if (zoom) await page.locator('[data-zoom-in]').click();
  if (replace) {
    const fcPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload again' }).click();
    const fc = await fcPromise;
    await fc.setFiles(path.join(corpus, replace));
  }
  await page.waitForTimeout(3500);
  console.log(`${label}: errors=${JSON.stringify(errors)}`);
  console.log('  canvases:', JSON.stringify(await canvasStats(page)));
  await page.close();
}

await run('baseline-simple', {});
await run('race-replace-simple', { zoom: true, replace: 'simple-3p.pdf' });
await run('race-replace-twelve', { zoom: true, replace: 'twelve-pages.pdf' });
await browser.close();
