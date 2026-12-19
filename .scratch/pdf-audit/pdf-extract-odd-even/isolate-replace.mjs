import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

async function scenario(label, { initial, replace, zoom = [] }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text().slice(0, 200)}`); });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, initial));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(700);
  for (const z of zoom) { await page.locator(z).click(); }
  if (zoom.length) await page.waitForTimeout(700);
  const fcPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const fc = await fcPromise;
  await fc.setFiles(path.join(corpus, replace));
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({
    meta: document.querySelector('.converter-preview-meta')?.textContent,
    pages: document.querySelectorAll('.pdf-page, [data-pdf-page], canvas').length,
    zoom: document.querySelector('.preview-zoom-label')?.textContent,
  }));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-extract-odd-even/repro-${label}.png` });
  console.log(`${label}: errors=${JSON.stringify(errors)} state=${JSON.stringify(state)}`);
  await page.close();
}

await scenario('replace-twelve-nozoom', { initial: 'simple-3p.pdf', replace: 'twelve-pages.pdf' });
await scenario('replace-twelve-zoomin', { initial: 'simple-3p.pdf', replace: 'twelve-pages.pdf', zoom: ['[data-zoom-in]'] });
await scenario('replace-simple-nozoom', { initial: 'twelve-pages.pdf', replace: 'simple-3p.pdf' });
await scenario('replace-rotated-nozoom', { initial: 'simple-3p.pdf', replace: 'rotated.pdf' });
await scenario('replace-sixty-nozoom', { initial: 'simple-3p.pdf', replace: 'sixty-pages.pdf' });
await browser.close();
