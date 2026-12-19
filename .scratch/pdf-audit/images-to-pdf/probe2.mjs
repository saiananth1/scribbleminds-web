import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
const picker = page.locator('input[type=file][data-picker]');

const names = ['rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp', 'still.heic', 'phone-size.heic', 'rgba.tiff', 'gray.tiff', 'two-pages.tiff', 'sixteen-bit.tiff', 'oriented.jpg'];
await picker.setInputFiles(names.map((n) => path.join(FIX, n)));
await page.waitForTimeout(1200);
console.log('status:', await page.locator('[data-status]').textContent());
console.log('rows:', await page.locator('[data-list] > li').count());
console.log('captions:', JSON.stringify(await page.locator('[data-list] > li > span').allTextContents()));
await page.screenshot({ path: path.join(OUT, 'list-12-desktop.png'), fullPage: true });

// Move up on second row
const row2 = page.locator('[data-list] > li').nth(1);
const row2Name = await row2.locator('span').first().textContent();
await row2.getByRole('button', { name: /Move .* up/ }).click();
await page.waitForTimeout(300);
console.log('move-up status:', await page.locator('[data-status]').textContent());
console.log('first caption now:', await page.locator('[data-list] > li').first().locator('span').first().textContent(), '(moved', row2Name, ')');

// Rotate right first row
await page.locator('[data-list] > li').first().getByRole('button', { name: /Rotate .* right/ }).click();
await page.waitForTimeout(300);
console.log('after rotate caption:', await page.locator('[data-list] > li').first().locator('span').first().textContent());

// Remove third row
const thirdName = await page.locator('[data-list] > li').nth(2).locator('span').first().textContent();
await page.locator('[data-list] > li').nth(2).getByRole('button', { name: /^Remove / }).click();
await page.waitForTimeout(400);
console.log('remove status:', await page.locator('[data-status]').textContent());
console.log('rows after remove:', await page.locator('[data-list] > li').count(), 'removed:', thirdName);

// Create PDF
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
const downloadLink = page.getByRole('link', { name: /Download PDF/ });
await downloadLink.waitFor({ timeout: 180000 });
const dlPromise = page.waitForEvent('download', { timeout: 180000 });
await downloadLink.click();
const dl = await dlPromise;
const saved = path.join(OUT, 'mixed-11.pdf');
await dl.saveAs(saved);
console.log('download:', dl.suggestedFilename(), fs.statSync(saved).size, 'bytes');
const pdf = await PDFDocument.load(fs.readFileSync(saved));
console.log('pdf pages:', pdf.getPages().length);
const pageInfo = pdf.getPages().map((p, i) => {
  const res = p.node.Resources();
  const xo = res?.lookup(pdf.context.obj('XObject'));
  return { i: i + 1, w: Math.round(p.getWidth()), h: Math.round(p.getHeight()), xobjects: xo ? xo.keys().length : 0 };
});
console.log(JSON.stringify(pageInfo));
await page.screenshot({ path: path.join(OUT, 'results-desktop.png'), fullPage: true });
console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
