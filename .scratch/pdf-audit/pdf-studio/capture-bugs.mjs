// Reproduce the pdf-studio findings and capture screenshots.
import { chromium } from 'playwright';
import path from 'node:path';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-studio');

const browser = await chromium.launch();

async function capture(name, { file, mode, degrees, pages, viewport = { width: 1440, height: 1000 } }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${String(e).slice(0, 200)}`));
  await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
  await page.locator('input[data-wb-file]').setInputFiles(path.join(CORPUS, file));
  await page.waitForTimeout(900);
  if (mode) await page.locator('[name=mode]').selectOption(mode);
  if (degrees !== undefined) await page.locator('[name=degrees]').fill(degrees);
  if (pages !== undefined) await page.locator('[name=pages]').fill(pages);
  await page.locator('[data-wb-run]').click();
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => ({
    meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? '',
    error: document.querySelector('[data-wb-error]')?.textContent?.trim() ?? '',
    download: document.querySelector('[data-wb-actions] a[download]')?.getAttribute('download') ?? '',
    downloadVisible: Boolean(document.querySelector('[data-wb-actions] a[download]')),
  }));
  await page.locator('.wb-shell, main').first().scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  console.log(name, JSON.stringify(state), logs.length ? `LOGS: ${logs.join(' | ')}` : 'no console errors');
  await context.close();
}

await capture('bug-protected-accepted', { file: 'protected.pdf' });
await capture('bug-rotate-45-internal-error', { file: 'simple-3p.pdf', degrees: '45' });
await capture('bug-extract-999-whole-doc', { file: 'simple-3p.pdf', mode: 'extract', pages: '999' });
await capture('bug-protected-accepted-mobile', { file: 'protected.pdf', viewport: { width: 390, height: 844 } });
await browser.close();
