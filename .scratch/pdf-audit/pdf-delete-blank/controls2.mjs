import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-delete-blank';

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });

async function choose(name) {
  await page.setInputFiles('input[type=file][data-wb-file]', `${CORPUS}/${name}`);
  await page.waitForSelector('form[data-wb-stage="workspace"]');
}
async function run() {
  await page.click('button[data-wb-run]');
  await page.waitForFunction(() => {
    const form = document.querySelector('form[data-workbench-tool]');
    const err = form.querySelector('[data-wb-error]');
    const dl = form.querySelector('[data-wb-actions] a[download]');
    return !form.querySelector('[data-wb-run]').disabled && ((err && !err.hidden && err.textContent.trim()) || dl);
  }, null, { timeout: 90000 });
}

await page.goto(`${BASE}/pdf-tools/pdf-delete-blank/`, { waitUntil: 'networkidle' });

// multi-page export -> zip
await choose('blank-mixed.pdf');
await run();
await page.click('.editor-secondary-row .compress-export > button');
const dlp = page.waitForEvent('download', { timeout: 60000 });
await page.click('.editor-secondary-row .compress-menu [role="menuitem"]:has-text("Image (.jpg)")');
const dl = await dlp;
const zipPath = `${OUT}/export-blank-mixed.jpg.zip`;
await dl.saveAs(zipPath);
console.log('multi-page export filename:', dl.suggestedFilename());
const { execFileSync } = await import('node:child_process');
try { console.log(execFileSync('unzip', ['-l', zipPath]).toString()); } catch (e) { console.log('unzip failed', e.message); }

// 60 pages: export limit
await choose('sixty-pages.pdf');
await run();
await page.click('.editor-secondary-row .compress-export > button');
await page.click('.editor-secondary-row .compress-menu [role="menuitem"]:has-text("Image (.png)")');
await page.waitForTimeout(4000);
console.log('export-60 error:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));
console.log('export-60 status:', JSON.stringify(await page.locator('[data-wb-status]').textContent()));

// print on 60 pages
await page.click('button[aria-label^="Print result"]');
await page.waitForTimeout(4000);
console.log('print-60 status:', JSON.stringify(await page.locator('[data-wb-status]').textContent()));
console.log('print-60 error:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));

// full-width comma + spaces + overlap + duplicates
await choose('twelve-pages.pdf');
await page.selectOption('select[name="mode"]', 'ranges');
await page.fill('input[name="pages"]', ' 2 ， 3-4, 4 , 2 ');
await run();
const meta = await page.locator('[data-wb-meta]').textContent();
console.log('parser edge meta:', JSON.stringify(meta), '(expect Kept 8 of 12 pages)');

await b.close();
