import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

async function scenario(label, { replace, zoom = '[data-zoom-in]' }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text().slice(0, 200)}`); });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  await page.locator(zoom).click();
  const fcPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const fc = await fcPromise;
  await fc.setFiles(path.join(corpus, replace));
  await page.waitForTimeout(3000);
  const state = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')];
    return {
      meta: document.querySelector('.converter-preview-meta')?.textContent,
      zoom: document.querySelector('.preview-zoom-label')?.textContent,
      canvasCount: canvases.length,
      canvasSizes: canvases.slice(0, 4).map((c) => `${c.width}x${c.height}`),
      pageLabels: [...document.querySelectorAll('.pdf-page-label, .preview-page-label')].slice(0, 6).map((e) => e.textContent.trim()),
    };
  });
  console.log(`${label}: errors=${JSON.stringify(errors)} state=${JSON.stringify(state)}`);
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-extract-odd-even/race-${label}.png` });
  await page.close();
}

await scenario('replace-twelve', { replace: 'twelve-pages.pdf' });
await scenario('replace-simple', { replace: 'simple-3p.pdf' });
await scenario('replace-rotated', { replace: 'rotated.pdf' });
await browser.close();
