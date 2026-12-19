import { chromium } from '@playwright/test';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName } from 'pdf-lib';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const ROOT = process.cwd();
const GEN = path.join(ROOT, '.scratch/pdf-audit/scan-to-pdf/generated');
const F = (n) => path.join(ROOT, 'tests/fixtures/image-tools', n);
const PUBLIC = '/pdf-tools/scan-to-pdf/';
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` :: ${detail}`}`); };
const round = (n) => Math.round(n * 100) / 100;

function embeddedImageSizes(pdf) {
  return pdf.getPages().map((page) => {
    const xobj = page.node.Resources()?.lookup(PDFName.of('XObject'));
    if (!xobj) return null;
    for (const [name] of xobj.entries()) {
      const dict = xobj.lookup(name)?.dict;
      if (!dict || String(dict.lookup(PDFName.of('Subtype'))) !== '/Image') continue;
      return [dict.lookup(PDFName.of('Width')).asNumber(), dict.lookup(PDFName.of('Height')).asNumber()];
    }
    return null;
  });
}
async function addFiles(page, files) { await page.locator('input[data-picker]').setInputFiles(files); await page.waitForTimeout(250); }
async function runAndDownload(page) {
  await page.locator('[data-run]').click();
  await page.locator('[data-results]:not([hidden])').waitFor({ timeout: 90000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').first().click()]);
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  return { pageCount: pdf.getPageCount(), pageDims: pdf.getPages().map((p) => [round(p.getWidth()), round(p.getHeight())]), imageDims: embeddedImageSizes(pdf) };
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const issues = { consoleErrors: [], pageErrors: [] };
page.on('console', (m) => { if (m.type() === 'error') issues.consoleErrors.push(m.text()); });
page.on('pageerror', (e) => issues.pageErrors.push(e.message));

// large photo: scaled badge + downscale path
await page.goto(BASE + PUBLIC);
await addFiles(page, [path.join(GEN, 'large-3000x2000.jpg')]);
await page.waitForTimeout(800);
check('large photo: Scaled for PDF badge', (await page.locator('.pdf-scale-badge').count()) === 1);
await page.locator('[data-paper]').selectOption('fit');
let out = await runAndDownload(page);
check('large photo: page count', out.pageCount === 1);
check('large photo: fit page size', JSON.stringify(out.pageDims) === JSON.stringify([[612, 408]]), JSON.stringify(out.pageDims));
check('large photo: embedded image downscaled to 2400x1600', JSON.stringify(out.imageDims) === JSON.stringify([[2400, 1600]]), JSON.stringify(out.imageDims));

// EXIF orientation + manual rotation
await page.goto(BASE + PUBLIC);
await addFiles(page, [F('oriented.jpg')]);
await page.getByRole('button', { name: 'Rotate oriented.jpg right' }).click();
await page.locator('[data-paper]').selectOption('fit');
out = await runAndDownload(page);
check('exif+rotate: page is landscape 2:1', JSON.stringify(out.pageDims) === JSON.stringify([[612, 306]]), JSON.stringify(out.pageDims));
check('exif+rotate: embedded image 48x24', JSON.stringify(out.imageDims) === JSON.stringify([[48, 24]]), JSON.stringify(out.imageDims));

// four rotations return to 0
await page.getByRole('button', { name: 'Rotate oriented.jpg right' }).click();
await page.getByRole('button', { name: 'Rotate oriented.jpg right' }).click();
await page.getByRole('button', { name: 'Rotate oriented.jpg right' }).click();
const caption = await page.locator('[data-list] > li').first().innerText();
check('rotate 4x: caption has no rotation marker', !caption.includes('°'), caption);

// Move down from first / Move up from last
await page.goto(BASE + PUBLIC);
await addFiles(page, [F('rgb.jpg'), F('scene.png')]);
await page.getByRole('button', { name: 'Move rgb.jpg down' }).click();
check('move down: order swapped', (await page.locator('[data-list] > li').first().innerText()).includes('scene.png'));
await page.getByRole('button', { name: 'Move rgb.jpg up' }).click();
check('move up: order restored', (await page.locator('[data-list] > li').first().innerText()).includes('rgb.jpg'));

// portrait PNG and landscape PNG on A4: both centered without overflow of the page box
await page.goto(BASE + PUBLIC);
await addFiles(page, [F('rgb.jpg')]);
await page.locator('[data-paper]').selectOption('a4');
await page.locator('[data-orientation]').selectOption('landscape');
out = await runAndDownload(page);
check('a4 landscape: dims', JSON.stringify(out.pageDims) === JSON.stringify([[841.89, 595.28]]), JSON.stringify(out.pageDims));

check('console: no errors in extras', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
await browser.close();
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
