import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
await page.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(300);
await page.locator('[data-wb-run]').click();
await page.waitForSelector('[data-wb-meta]:not([hidden])');
const st = async (tag) => console.log(tag, {
  label: await page.locator('[data-wb-file-label]').textContent(),
  meta: await page.locator('[data-wb-meta]').textContent(),
  metaHidden: await page.locator('[data-wb-meta]').isHidden(),
  runVisible: await page.locator('[data-wb-run]').isVisible(),
  actions: await page.locator('[data-wb-actions] a').count(),
  stage: await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage'),
  inputs: await page.locator('input[type=file]').count(),
});
await st('after run');
const chooserPromise = page.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null);
await page.locator('[data-upload-again]').click();
const chooser = await chooserPromise;
console.log('chooser:', Boolean(chooser));
if (chooser) await chooser.setFiles('.scratch/pdf-edge-corpus/files/one-page.pdf');
await page.waitForTimeout(800);
await st('after new file');
await browser.close();
