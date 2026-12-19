import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { PDFDocument } from 'pdf-lib';

const require = createRequire(import.meta.url);
const jpeg = require('/Users/sai/Documents/Scribbleminds/node_modules/jpeg-js');

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const picker = page.locator('input[type=file][data-picker]');

async function getPdf(label) {
  const dlp = page.waitForEvent('download', { timeout: 120000 });
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const dl = await dlp;
  const saved = path.join(OUT, `${label}.pdf`);
  await dl.saveAs(saved);
  const pdf = await PDFDocument.load(fs.readFileSync(saved));
  const info = pdf.getPages().map((p) => {
    const xo = p.node.Resources()?.lookup(pdf.context.obj('XObject'));
    return { w: Math.round(p.getWidth()), h: Math.round(p.getHeight()), xo: xo ? xo.keys().length : 0 };
  });
  return { pages: pdf.getPages().length, info };
}

// --- badge for large images ---
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
const large = jpeg.encode({ width: 3000, height: 2000, data: Buffer.alloc(3000 * 2000 * 4, 200) }, 85);
const largePath = path.join(OUT, 'large-3000x2000.jpg');
fs.writeFileSync(largePath, large.data);
await picker.setInputFiles([largePath, path.join(FIX, 'phone-size.heic'), path.join(FIX, 'scene.png')]);
await page.waitForTimeout(1500);
console.log('badges:', JSON.stringify(await page.locator('[data-list] .pdf-scale-badge').allTextContents()));
console.log('badge rows:', JSON.stringify(await page.locator('[data-list] > li').evaluateAll((rows) => rows.map((r) => r.textContent?.slice(0, 90)))));

// --- rotation applies to output ---
await page.reload({ waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'scene.png')]);
await page.waitForTimeout(600);
await page.locator('[data-list] > li').first().getByRole('button', { name: /Rotate .* right/ }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
console.log('rotated 90:', JSON.stringify(await getPdf('rotated-90')));
// rotate again to 180
await page.locator('[data-list] > li').first().getByRole('button', { name: /Rotate .* right/ }).click();
await page.waitForTimeout(300);
console.log('after second rotate results hidden:', await page.locator('[data-results]').isHidden());
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
console.log('rotated 180:', JSON.stringify(await getPdf('rotated-180')));

// --- results current message on double click ---
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.waitForTimeout(500);
console.log('double-click status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// --- download link attributes ---
const linkInfo = await page.getByRole('link', { name: /Download PDF/ }).evaluate((a) => ({ text: a.textContent?.trim(), download: a.getAttribute('download'), href: a.getAttribute('href')?.slice(0, 30) }));
console.log('link info:', JSON.stringify(linkInfo));

// --- adding more after results clears them ---
await page.locator('input[type=file][data-picker]').setInputFiles([path.join(FIX, 'rgb.jpg')]);
await page.waitForTimeout(700);
console.log('results hidden after add:', await page.locator('[data-results]').isHidden(), 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// --- 30 image boundary ---
await page.reload({ waitUntil: 'networkidle' });
await picker.setInputFiles(Array.from({ length: 30 }, () => path.join(FIX, 'scene.png')));
await page.waitForTimeout(2500);
console.log('30 rows:', await page.locator('[data-list] > li').count(), 'error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 180000 });
console.log('30-image PDF:', JSON.stringify(await getPdf('thirty-pages')));

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
