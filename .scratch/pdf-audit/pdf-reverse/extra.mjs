import { chromium } from 'playwright';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-reverse';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const TMP = path.join(OUT, 'fixtures');
await mkdir(TMP, { recursive: true });
const longName = `${'very-long-document-name-'.repeat(8)}final.pdf`;
const unicodeName = 'café 图片 – test.pdf';
await copyFile(path.join(CORPUS, 'simple-3p.pdf'), path.join(TMP, longName));
await copyFile(path.join(CORPUS, 'simple-3p.pdf'), path.join(TMP, unicodeName));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => errs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:4361/app/pdf-reverse/', { waitUntil: 'networkidle' });

// 1. clicking the drop zone opens a file chooser
const drop = page.locator('[data-wb-drop]').first();
const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), drop.click()]);
await chooser.setFiles(path.join(CORPUS, 'one-page.pdf'));
await page.waitForTimeout(1500);
console.log('chooser click ->', JSON.stringify({ fileLabel: (await page.locator('[data-wb-file-label]').first().innerText()).trim(), stage: await page.getAttribute('form[data-workbench-tool]', 'data-wb-stage') }));

// 2. run then Escape closes Export As; long name layout; unicode name
await page.locator('[data-wb-run]').first().click();
await page.waitForSelector('[data-wb-actions] a[download]', { timeout: 60000 });
await page.getByRole('button', { name: 'Export As' }).first().click();
const menuOpen = await page.getByRole('menu').isVisible();
await page.keyboard.press('Escape');
const menuClosed = !(await page.getByRole('menu').isVisible().catch(() => false));
const focusAfter = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 30));
console.log('export menu', JSON.stringify({ menuOpen, menuClosed, focusAfter }));

// 3. final print status (wait until no longer 'Preparing')
await page.locator('[aria-label^="Print result"]').first().click();
await page.waitForFunction(() => {
  const s = document.querySelector('[data-wb-status]')?.textContent || '';
  return s && !/Preparing/.test(s);
}, null, { timeout: 90000 });
console.log('print final ->', JSON.stringify({ status: (await page.locator('[data-wb-status]').first().innerText()).trim(), error: (await page.locator('[data-wb-error]').first().innerText()).trim() }));

// 4. long filename
await page.locator('input[type=file]').first().setInputFiles(path.join(TMP, longName));
await page.waitForTimeout(1800);
const longOverflow = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, label: document.querySelector('[data-wb-file-label]')?.textContent?.slice(0, 60), labelW: document.querySelector('[data-wb-file-label]')?.getBoundingClientRect().width }));
await page.locator('[data-wb-run]').first().click();
await page.waitForSelector('[data-wb-actions] a[download]', { timeout: 60000 });
const longDownload = await page.locator('[data-wb-actions] a[download]').first().getAttribute('download');
await page.screenshot({ path: path.join(OUT, 'shots', 'long-filename-mobile.png'), fullPage: true });
console.log('long name ->', JSON.stringify({ ...longOverflow, download: longDownload?.slice(0, 60), downloadLen: longDownload?.length }));

// 5. unicode filename
await page.locator('input[type=file]').first().setInputFiles(path.join(TMP, unicodeName));
await page.waitForTimeout(1800);
await page.locator('[data-wb-run]').first().click();
await page.waitForSelector('[data-wb-actions] a[download]', { timeout: 60000 });
const uniDownload = await page.locator('[data-wb-actions] a[download]').first().getAttribute('download');
const uniOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
await page.screenshot({ path: path.join(OUT, 'shots', 'unicode-filename-mobile.png'), fullPage: true });
console.log('unicode name ->', JSON.stringify({ download: uniDownload, overflow: uniOverflow }));

console.log('errors', JSON.stringify(errs));
await browser.close();
