import { chromium, devices, webkit } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const results = [];
const record = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));

async function pick(page, selector, path) {
  await page.locator(selector).first().setInputFiles(path);
}

// 1) extract-pdf-pages: 60 pages, separate mode -> notice rendered; reset clears mode
await page.goto(`${BASE}/app/extract-pdf-pages/`);
await pick(page, 'input[type=file]', `${CORPUS}/sixty-pages.pdf`);
await page.locator('[data-select-all]').click();
await page.getByLabel('Separate PDF for each chosen page').check();
await page.locator('[data-run]').click();
await page.locator('[data-downloads] li').first().waitFor({ timeout: 60000 });
const rows = await page.locator('[data-downloads] li').count();
const notice = await page.locator('.pdf-result-notice').innerText().catch(() => '');
record('extract separate capped at 30 with visible notice', rows === 30 && /Only the first 30/.test(notice), `rows=${rows} notice="${notice}"`);
await page.locator('[data-app-reset]').click();
await pick(page, 'input[type=file]', `${CORPUS}/simple-3p.pdf`);
record('reset restores combined output mode', await page.getByLabel('One PDF with all chosen pages').isChecked());

// 2) compress-pdf: continue list excludes itself; wrongType punctuation
await page.goto(`${BASE}/app/compress-pdf/`);
await pick(page, 'input[type=file]', `${CORPUS}/acroform.pdf`);
await page.getByRole('radio', { name: /Basic/ }).check();
await page.locator('[data-estimate-delta]').waitFor({ timeout: 30000 });
await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
await page.locator('[data-compress-done]').waitFor({ timeout: 60000 });
const nav = page.locator('[data-compress-continue]');
await nav.getByRole('button', { name: /Show more/ }).click();
const links = await nav.locator('li a').allInnerTexts();
record('continue list has no self link', !links.some(t => t.trim().startsWith('Compress')), `entries=${links.length}`);
await page.goto(`${BASE}/app/compress-pdf/`);
await pick(page, 'input[type=file]', `${CORPUS}/unicode.txt`);
const err = await page.locator('[data-error]').innerText({ timeout: 10000 }).catch(async () => page.locator('[data-wb-error]').innerText());
record('wrongType single period, lowercase one', /pages\.$/.test(err) && !/\.\.$/.test(err) && /Choose one PDF/.test(err), err);

// 3) compress-pdf mobile: Basic row not covered by sticky bar
const mobile = await browser.newContext({ ...devices['iPhone 13'] });
const mpage = await mobile.newPage();
await mpage.goto(`${BASE}/app/compress-pdf/`);
await pick(mpage, 'input[type=file]', `${CORPUS}/acroform.pdf`);
await mpage.waitForTimeout(800);
const covered = await mpage.evaluate(() => {
  const basic = [...document.querySelectorAll('label')].find(l => /Basic/.test(l.textContent || ''));
  if (!basic) return 'no Basic row';
  const r = basic.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return basic.contains(top) || top?.closest('label') === basic ? 'no' : `covered by ${top?.tagName}.${top?.className}`;
});
record('mobile Basic row not covered', covered === 'no', covered);
await mobile.close();

// 4) extract-pdf-images: padded JPEG + protected message
await page.goto(`${BASE}/app/extract-pdf-images/`);
await pick(page, 'input[type=file]', '.scratch/pdf-audit/extract-pdf-images/fixtures/padded-jpeg.pdf');
await page.getByRole('button', { name: 'Extract JPEGs', exact: true }).click();
await page.waitForTimeout(4000);
const dlCount = await page.locator('a[download$=".jpg"]').count();
record('padded JPEG extracted', dlCount === 3, `downloads=${dlCount}`);
await page.goto(`${BASE}/app/extract-pdf-images/`);
await pick(page, 'input[type=file]', `${CORPUS}/protected.pdf`);
await page.getByRole('button', { name: 'Extract JPEGs', exact: true }).click();
const protectMsg = await page.locator('[data-error], [data-wb-error]').first().innerText({ timeout: 15000 }).catch(() => '');
record('protected PDF shows encrypted message', /encrypted/i.test(protectMsg), protectMsg);

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
