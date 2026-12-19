// Download outputs at opacity 1 / 30 / 100 to inspect gState (ca) values.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/watermark-pdf/downloads';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
for (const opacity of ['1', '30', '100']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 20000 });
  await page.locator('input[name=text]').fill('DRAFT');
  await page.locator('input[name=opacity]').fill(opacity);
  await page.waitForTimeout(300);
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-result-list] a[download]').first().click()]);
  await download.saveAs(`${OUT}/opacity-${opacity}.pdf`);
  console.log('saved', opacity, download.suggestedFilename());
  await page.close();
}
await browser.close();
