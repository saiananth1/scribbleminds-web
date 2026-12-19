import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const BASE = 'http://127.0.0.1:4361';
fs.mkdirSync(path.join(OUT, 'fixtures'), { recursive: true });

async function makePdf(name, pages, width = 612, height = 792) {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pages; i++) doc.addPage([width, height]).drawText(`Page ${i}`, { x: 72, y: height - 100, size: 20 });
  const file = path.join(OUT, 'fixtures', name);
  fs.writeFileSync(file, await doc.save());
  return file;
}

const browser = await chromium.launch({ headless: true });

async function convert(context, file, pages) {
  const page = await context.newPage();
  await page.goto(`${BASE}/app/pdf-to-jpg/`);
  await page.locator('input[data-file]').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false || document.querySelector('[data-group-error]')?.textContent?.trim());
  if (pages !== undefined) await page.getByLabel('Pages to export').fill(pages);
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => {
    const busy = document.querySelector('form')?.getAttribute('aria-busy') === 'true';
    return !busy && (document.querySelector('[data-results]')?.hidden === false || document.querySelector('[data-error-summary][data-visible]'));
  }, null, { timeout: 240000 });
  const error = (await page.locator('[data-error]').textContent() || '').trim();
  const links = page.locator('[data-result-list] a[download]');
  const count = await links.count();
  const dims = [];
  for (let i = 0; i < count; i++) {
    const href = await links.nth(i).getAttribute('href');
    const b64 = await page.evaluate(async (url) => {
      const blob = await (await fetch(url)).blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = ''; for (let j = 0; j < bytes.length; j += 0x8000) s += String.fromCharCode(...bytes.subarray(j, j + 0x8000));
      return btoa(s);
    }, href);
    const meta = await sharp(Buffer.from(b64, 'base64')).metadata();
    dims.push(`${meta.format} ${meta.width}x${meta.height}`);
  }
  await page.close();
  return { error, count, dims };
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

// 1. maxSide cap on a huge page
const big = await makePdf('large-page.pdf', 1, 2400, 1800);
console.log('large-page:', JSON.stringify(await convert(desktop, big, '')));

// 2. 30-page vs 31-page PDF, exporting only page 1-2
const p30 = await makePdf('thirty.pdf', 30);
const p31 = await makePdf('thirty-one.pdf', 31);
const p35 = await makePdf('thirty-five.pdf', 35);
console.log('thirty 1-2:', JSON.stringify(await convert(desktop, p30, '1-2')));
console.log('thirty-one 1-2:', JSON.stringify(await convert(desktop, p31, '1-2')));
console.log('thirty-five 1-2:', JSON.stringify(await convert(desktop, p35, '1-2')));

// 3. Upload again resets the workspace and a second file converts
{
  const page = await desktop.newPage();
  await page.goto(`${BASE}/app/pdf-to-jpg/`);
  await page.locator('input[data-file]').setInputFiles(path.join(CORPUS, 'one-page.pdf'));
  await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-results]')?.hidden === false, null, { timeout: 120000 });
  await page.getByRole('button', { name: 'Upload again' }).click();
  console.log('upload-again: results hidden =', await page.locator('[data-results]').isHidden(), 'controls visible =', await page.locator('[data-controls]').isVisible());
  await page.locator('input[data-file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
  await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-results]')?.hidden === false, null, { timeout: 120000 });
  console.log('upload-again second run links =', await page.locator('[data-result-list] a[download]').count());
  await page.close();
}

// 4. Reset tool button
{
  const page = await desktop.newPage();
  await page.goto(`${BASE}/app/pdf-to-jpg/`);
  await page.locator('input[data-file]').setInputFiles(path.join(CORPUS, 'one-page.pdf'));
  await page.waitForFunction(() => document.querySelector('[data-selection]')?.hidden === false);
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await page.waitForTimeout(300);
  console.log('reset: controls visible =', await page.locator('[data-controls]').isVisible(), 'workspace hidden =', await page.locator('[data-generic-workspace]').isHidden());
  await page.close();
}

// 5. Mobile conversion
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
console.log('mobile one-page:', JSON.stringify(await convert(mobile, path.join(CORPUS, 'one-page.pdf'), '')));

await browser.close();
