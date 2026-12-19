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

async function create(names) {
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await picker.setInputFiles(names.map((n) => n.startsWith('/') ? n : path.join(FIX, n)));
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 180000 });
}

// --- 1. Export As PNG for 2-page PDF -> zip ---
await create(['scene.png', 'rgb.jpg']);
await page.getByRole('button', { name: 'Export As' }).click();
await page.waitForTimeout(200);
console.log('menu visible:', await page.getByRole('menuitem', { name: 'Image (.png)' }).isVisible());
const zipPromise = page.waitForEvent('download', { timeout: 120000 });
await page.getByRole('menuitem', { name: 'Image (.png)' }).click();
const zipDl = await zipPromise;
const zipPath = path.join(OUT, 'export-two-png.zip');
await zipDl.saveAs(zipPath);
console.log('export png download:', zipDl.suggestedFilename(), fs.statSync(zipPath).size, 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// --- 2. Export As JPG for 1-page PDF -> single jpg ---
await create(['scene.png']);
await page.getByRole('button', { name: 'Export As' }).click();
const jpgPromise = page.waitForEvent('download', { timeout: 120000 });
await page.getByRole('menuitem', { name: 'Image (.jpg)' }).click();
const jpgDl = await jpgPromise;
const jpgPath = path.join(OUT, 'export-one.jpg');
await jpgDl.saveAs(jpgPath);
const decoded = jpeg.decode(fs.readFileSync(jpgPath));
console.log('export jpg download:', jpgDl.suggestedFilename(), decoded.width, 'x', decoded.height, 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// --- 3. Print result ---
await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed += 1; window.dispatchEvent(new Event('afterprint')); }; });
await page.getByRole('button', { name: /^Print result/ }).click();
await page.waitForTimeout(2500);
console.log('print calls:', await page.evaluate(() => window.__printed), 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()), 'error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));

// --- 4. Delete result ---
await page.getByRole('button', { name: /^Delete result/ }).click();
await page.waitForTimeout(600);
console.log('after delete: results hidden', await page.locator('[data-results]').isHidden(), 'rows', await page.locator('[data-list] > li').count(), 'choose visible', await page.locator('[data-choose]').isVisible(), 'status', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// --- 5. duplicates then remove first ---
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'scene.png'), path.join(FIX, 'scene.png')]);
await page.waitForTimeout(600);
await page.locator('[data-list] > li').first().getByRole('button', { name: /^Remove / }).click();
await page.waitForTimeout(400);
console.log('dup after remove captions:', JSON.stringify(await page.locator('[data-list] > li span').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /^\d+\. /.test(t ?? '')))));
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
const dlp = page.waitForEvent('download');
await page.getByRole('link', { name: /Download PDF/ }).click();
const dl = await dlp;
const saved = path.join(OUT, 'dup-one.pdf');
await dl.saveAs(saved);
console.log('dup PDF pages:', (await PDFDocument.load(fs.readFileSync(saved))).getPages().length);

// --- 6. abort via header reset during job ---
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'phone-size.heic'), path.join(FIX, 'rgba.tiff')]);
await page.waitForTimeout(600);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.waitForTimeout(150);
await page.getByRole('button', { name: 'Reset tool' }).click();
await page.waitForTimeout(1500);
console.log('after abort: rows', await page.locator('[data-list] > li').count(), 'error', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()), 'run disabled', await page.locator('[data-run]').isDisabled().catch(() => 'n/a'));
await page.screenshot({ path: path.join(OUT, 'abort-reset.png'), fullPage: true });

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
