import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const DIR = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-structure';
const browser = await chromium.launch();

async function inspect(page, file) {
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('.wb-table') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('.wb-table tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()));
    return Object.fromEntries(rows.slice(1));
  });
}

for (const name of ['font-uncompressed.pdf', 'font-compressed.pdf']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
  const rows = await inspect(page, path.join(DIR, name));
  console.log(name, '=> Fonts found:', JSON.stringify(rows['Fonts found']));
  await ctx.close();
}
for (const name of ['simple-3p.pdf', 'tables.pdf']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
  const rows = await inspect(page, path.join(DIR, '../../pdf-edge-corpus/files', name));
  console.log(name, '=> Fonts found:', JSON.stringify(rows['Fonts found']));
  await ctx.close();
}

// drag & drop control
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
  const b64 = fs.readFileSync(path.join(DIR, '../../pdf-edge-corpus/files/simple-3p.pdf')).toString('base64');
  const dt = await page.evaluateHandle(({ b64 }) => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], 'dropped-simple-3p.pdf', { type: 'application/pdf' }));
    return dt;
  }, { b64 });
  await page.dispatchEvent('.wb-input-panel', 'drop', { dataTransfer: dt });
  await page.waitForFunction(() => document.querySelector('.wb-table') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const dropped = await page.evaluate(() => ({
    fileName: document.querySelector('[data-wb-file-label]')?.textContent?.trim(),
    pages: [...document.querySelectorAll('.wb-table tr')].map((tr) => tr.textContent.trim()).find((t) => t.startsWith('Pages')),
  }));
  console.log('drop =>', JSON.stringify(dropped), 'pageErrors:', JSON.stringify(errs));
  await ctx.close();
}

// status timing after a normal upload
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(path.join(DIR, '../../pdf-edge-corpus/files/simple-3p.pdf'));
  const samples = [];
  for (let i = 0; i < 8; i += 1) {
    await page.waitForTimeout(150);
    samples.push(await page.evaluate(() => ({
      status: document.querySelector('[data-wb-status]')?.textContent?.trim(),
      meta: document.querySelector('[data-wb-meta]')?.textContent?.trim(),
      rows: document.querySelectorAll('.wb-table tr').length,
    })));
  }
  console.log('status samples:', JSON.stringify(samples));
  await ctx.close();
}

await browser.close();
