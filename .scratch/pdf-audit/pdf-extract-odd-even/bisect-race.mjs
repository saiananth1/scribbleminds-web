import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

async function scenario(label, { zoomSequence = [], waits = false, parity = false, replace = 'twelve-pages.pdf' }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let step = 'load';
  const errors = [];
  page.on('pageerror', (e) => errors.push(`[${step}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${step}] console.error: ${m.text().slice(0, 200)}`); });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  step = 'upload';
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('.preview-zoom-label').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  step = 'zoom';
  for (const z of zoomSequence) {
    await page.locator(z).click();
    if (waits) await page.waitForTimeout(800);
  }
  if (parity) { step = 'parity'; await page.locator('select[name=parity]').selectOption('even'); }
  step = 'replace';
  const fcPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const fc = await fcPromise;
  await fc.setFiles(path.join(corpus, replace));
  await page.waitForTimeout(2500);
  console.log(`${label}: errors=${JSON.stringify(errors)}`);
  await page.close();
}

await scenario('rapid-zoom', { zoomSequence: ['[data-zoom-in]', '[data-zoom-out]', '[data-zoom-fit]'] });
await scenario('slow-zoom', { zoomSequence: ['[data-zoom-in]', '[data-zoom-out]', '[data-zoom-fit]'], waits: true });
await scenario('parity-only', { parity: true });
await scenario('zoomin-only', { zoomSequence: ['[data-zoom-in]'] });
await scenario('zoomfit-only', { zoomSequence: ['[data-zoom-fit]'] });
await browser.close();
