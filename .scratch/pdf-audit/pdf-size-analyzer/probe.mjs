import { chromium } from 'playwright';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const events = [];
page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page.on('pageerror', (e) => events.push('pageerror: ' + e.message));

async function runOn(url, file, label) {
  await page.goto(url, { waitUntil: 'networkidle' });
  const clear = await page.locator('[data-wb-clear]').count();
  const clearVisible = clear ? await page.locator('[data-wb-clear]').first().isVisible() : false;
  await page.locator('input[type=file][data-wb-file]').first().setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table') || document.querySelector('[data-wb-error]:not([hidden])'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  const res = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-wb-output] .wb-table tr')].map((tr) => [...tr.querySelectorAll('th,td')].map((c) => c.textContent?.trim()));
    return {
      meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() || '',
      rows,
      error: document.querySelector('[data-wb-error]:not([hidden])')?.textContent?.trim() || '',
    };
  });
  const size = statSync(file).size;
  console.log(`\n== ${label} (${file}, ${size} bytes)`);
  console.log('clear button count/visible:', clear, clearVisible);
  console.log('meta:', JSON.stringify(res.meta));
  if (res.error) console.log('error:', res.error);
  const map = Object.fromEntries(res.rows.slice(1).map((r) => [r[0], r[1]]));
  console.log('rows:', JSON.stringify(map));
  if (map['Pages']) {
    const pages = Number(map['Pages']);
    const expectedAvg = (size / Math.max(1, pages) / 1024).toFixed(1) + ' KB';
    console.log('avg row:', map['Average per page'], '| expected:', expectedAvg, map['Average per page'] === expectedAvg ? 'MATCH' : 'MISMATCH');
    const metaMatch = res.meta.match(/^([\d.]+) KB across (\d+) page(?:s)? \(~([\d.]+) KB\/page\)\.$/);
    console.log('meta parsed:', metaMatch && { kb: metaMatch[1], pages: metaMatch[2], perPage: metaMatch[3] },
      '| expected KB:', (size / 1024).toFixed(1), 'pages:', pages, 'perPage:', expectedAvg.replace(' KB', ''));
  }
}

for (const name of ['simple-3p.pdf', 'images.pdf', 'mixed-sizes.pdf', 'sixty-pages.pdf', 'protected.pdf', 'zero-byte.pdf']) {
  await runOn(`${BASE}/app/pdf-size-analyzer/`, join(CORPUS, name), `app ${name}`);
}
// Landing route embeds the same workbench
await runOn(`${BASE}/pdf-tools/pdf-size-analyzer/`, join(CORPUS, 'images.pdf'), 'landing images.pdf');
// Non-PDF content through the file input
await runOn(`${BASE}/app/pdf-size-analyzer/`, join(CORPUS, 'unicode.txt'), 'app unicode.txt');
console.log('\nconsole/pageerror events:', events.length ? events : 'none');
await browser.close();
