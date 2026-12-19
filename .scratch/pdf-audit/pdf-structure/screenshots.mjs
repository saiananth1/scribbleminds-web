import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const DIR = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-structure';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();

async function run(file, shotName) {
  await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('.wb-table'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
  const result = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.wb-table tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()));
    const block = document.querySelector('.wb-pdf-result');
    return { rows, blockText: block?.innerText };
  });
  await page.locator('.wb-pdf-result').screenshot({ path: path.join(DIR, shotName) });
  return result;
}

const a = await run(path.join(CORPUS, 'simple-3p.pdf'), 'fonts-simple-3p.png');
console.log('simple-3p Fonts row:', JSON.stringify(a.rows.find((r) => r[0] === 'Fonts found')));
const b = await run(path.join(DIR, 'font-uncompressed.pdf'), 'fonts-uncompressed.png');
console.log('font-uncompressed Fonts row:', JSON.stringify(b.rows.find((r) => r[0] === 'Fonts found')));
await browser.close();
