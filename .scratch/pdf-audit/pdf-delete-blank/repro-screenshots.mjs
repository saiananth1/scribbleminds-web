import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-delete-blank';

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });

async function choose(path) {
  await page.setInputFiles('input[type=file][data-wb-file]', path);
  await page.waitForSelector('form[data-wb-stage="workspace"]');
}
async function run() {
  await page.click('button[data-wb-run]');
  await page.waitForFunction(() => {
    const form = document.querySelector('form[data-workbench-tool]');
    const err = form.querySelector('[data-wb-error]');
    const dl = form.querySelector('[data-wb-actions] a[download]');
    return !form.querySelector('[data-wb-run]').disabled && ((err && !err.hidden && err.textContent.trim()) || dl);
  }, null, { timeout: 120000 });
}

await page.goto(`${BASE}/pdf-tools/pdf-delete-blank/`, { waitUntil: 'networkidle' });

// 1. huge range freeze
await choose(`${CORPUS}/twelve-pages.pdf`);
await page.selectOption('select[name="mode"]', 'ranges');
await page.fill('input[name="pages"]', '1-10000000000');
const t0 = Date.now();
await run();
const elapsed = Date.now() - t0;
await page.locator('.wb-fields').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/bug-huge-range.png` });
console.log('huge range run elapsed ms:', elapsed, 'meta:', JSON.stringify(await page.locator('[data-wb-meta]').textContent()));

// 2. protected.pdf in blank mode -> raw error
await choose(`${CORPUS}/protected.pdf`);
await page.selectOption('select[name="mode"]', 'blank');
await run();
console.log('protected blank error:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));
await page.screenshot({ path: `${OUT}/bug-protected-blank-error.png` });

// 3. protected.pdf in ranges mode -> silent stripped download
await choose(`${CORPUS}/protected.pdf`);
await page.selectOption('select[name="mode"]', 'ranges');
await page.fill('input[name="pages"]', '999');
await run();
console.log('protected ranges meta:', JSON.stringify(await page.locator('[data-wb-meta]').textContent()), 'download:', await page.locator('[data-wb-actions] a[download]').getAttribute('download').catch(() => null));
await page.screenshot({ path: `${OUT}/bug-protected-ranges-download.png` });

// 4. protected 12-page file in ranges mode -> internal pdf-lib error
await choose(`${OUT}/twelve-pages-protected.pdf`);
await page.selectOption('select[name="mode"]', 'ranges');
await page.fill('input[name="pages"]', '2');
await run();
console.log('protected-with-content ranges error:', JSON.stringify(await page.locator('[data-wb-error]').textContent()));
await page.screenshot({ path: `${OUT}/bug-protected-internal-error.png` });

await b.close();
