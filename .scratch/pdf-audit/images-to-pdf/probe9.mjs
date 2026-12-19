import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, isMobile: true, hasTouch: true });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const picker = page.locator('input[type=file][data-picker]');

// ---- 1. reset header button ----
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'scene.png'), path.join(FIX, 'rgb.jpg'), path.join(FIX, 'rgba.webp')]);
await page.waitForTimeout(800);
await page.getByLabel('Paper size').selectOption('a4');
await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
await page.getByLabel('Margins').selectOption('large');
await page.locator('[data-list] > li').first().getByRole('button', { name: /Rotate .* right/ }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Reset tool' }).click();
await page.waitForTimeout(500);
console.log('after reset rows:', await page.locator('[data-list] > li').count(),
  'controls hidden:', await page.locator('[data-controls]').isHidden(),
  'choose visible:', await page.locator('[data-choose]').isVisible(),
  'paper:', await page.locator('[data-paper]').inputValue(),
  'orientation:', await page.locator('[data-orientation]').inputValue(),
  'margin:', await page.locator('[data-fit-margin]').inputValue(),
  'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));
await page.screenshot({ path: path.join(OUT, 'reset-after.png'), fullPage: true });

// ---- 2. remove last image after error ----
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(OUT, 'corrupt.jpg')]);
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.waitForTimeout(1500);
console.log('corrupt error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));
await page.locator('[data-list] > li').first().getByRole('button', { name: /^Remove / }).click();
await page.waitForTimeout(500);
console.log('after removing last: rows', await page.locator('[data-list] > li').count(),
  'choose visible:', await page.locator('[data-choose]').isVisible(),
  'controls hidden:', await page.locator('[data-controls]').isHidden(),
  'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// ---- 3. HEIC preview ----
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'still.heic')]);
await page.waitForTimeout(700);
await page.locator('[data-list] > li').first().getByRole('button', { name: /^Preview / }).click();
await page.waitForTimeout(1500);
console.log('heic preview: drawer hidden', await page.locator('[data-preview-drawer]').isHidden(),
  'preview status:', JSON.stringify((await page.locator('[data-preview-status]').textContent())?.trim()),
  'error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));
await page.screenshot({ path: path.join(OUT, 'heic-preview-mobile.png'), fullPage: false });

// ---- 4. drop files ----
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
const png64 = fs.readFileSync(path.join(FIX, 'scene.png')).toString('base64');
const dropped = await page.evaluate((b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const file = new File([bytes], 'dropped-photo.png', { type: 'image/png' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const drop = document.querySelector('[data-drop]');
  drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  return true;
}, png64);
await page.waitForTimeout(1000);
console.log('drop dispatched:', dropped, 'captions:', JSON.stringify(await page.locator('[data-list] > li span').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /^\d+\. /.test(t ?? '')))));

// ---- 5. landing interaction ----
await page.goto(`${BASE}/pdf-tools/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'scene.png'), path.join(FIX, 'rgb.jpg')]);
await page.waitForTimeout(900);
console.log('landing controls hidden:', await page.locator('[data-controls]').isHidden());
await page.getByLabel('Paper size').selectOption('a4');
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
const dlp = page.waitForEvent('download');
await page.getByRole('link', { name: /Download PDF/ }).click();
const dl = await dlp;
const saved = path.join(OUT, 'landing-a4.pdf');
await dl.saveAs(saved);
const pdf = await PDFDocument.load(fs.readFileSync(saved));
console.log('landing A4 pages:', pdf.getPages().length, 'dims:', pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]));

// ---- 6. mobile viewport screenshots ----
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles(['rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp', 'still.heic'].map((n) => path.join(FIX, n)));
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(OUT, 'mobile-top.png') });
await page.locator('[data-paper]').scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(OUT, 'mobile-settings.png') });
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 180000 });
await page.getByRole('link', { name: /Download PDF/ }).scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(OUT, 'mobile-results.png') });

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
