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
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

const picker = page.locator('input[type=file][data-picker]');
const captions = () => page.locator('[data-list] > li span').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /^\d+\. /.test(t ?? '')));

await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles(['/Users/sai/Documents/Scribbleminds/tests/fixtures/red-and-transparent.png', path.join(FIX, 'scene.png')]);
await page.waitForTimeout(800);
console.log('badges:', JSON.stringify(await page.locator('[data-list] .pdf-scale-badge').allTextContents()));
console.log('notes:', JSON.stringify(await page.locator('[data-list] .pdf-hint').allTextContents()));

// Preview first row
await page.locator('[data-list] > li').first().getByRole('button', { name: /^Preview / }).click();
await page.waitForTimeout(1000);
console.log('preview drawer hidden:', await page.locator('[data-preview-drawer]').isHidden(), 'canvas:', await page.locator('[data-sheet] canvas').count());
await page.screenshot({ path: path.join(OUT, 'preview-desktop.png'), fullPage: true });
await page.getByRole('button', { name: 'Close preview' }).click();

// Drag reorder: drag row0 onto row2
const dragged = await page.evaluate(() => {
  const rows = document.querySelectorAll('[data-list] > li');
  const dt = new DataTransfer();
  rows[0].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
  rows[1].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  rows[1].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  rows[0].dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  return true;
});
await page.waitForTimeout(400);
console.log('drag dispatched:', dragged, 'captions:', JSON.stringify(await captions()), 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// Add more files via picker
const chooserPromise = page.waitForEvent('filechooser');
await page.getByRole('button', { name: '+ Add images' }).click();
const chooser = await chooserPromise;
await chooser.setFiles(path.join(FIX, 'rgb.jpg'));
await page.waitForTimeout(600);
console.log('after add-more captions:', JSON.stringify(await captions()));

// Create, download single transparent png PDF and inspect pixels
await page.reload({ waitUntil: 'networkidle' });
await picker.setInputFiles(['/Users/sai/Documents/Scribbleminds/tests/fixtures/red-and-transparent.png']);
await page.waitForTimeout(600);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
const dlp = page.waitForEvent('download');
await page.getByRole('link', { name: /Download PDF/ }).click();
const dl = await dlp;
const saved = path.join(OUT, 'transparent-single.pdf');
await dl.saveAs(saved);
const buf = fs.readFileSync(saved);
const start = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
const end = buf.lastIndexOf(Buffer.from([0xff, 0xd9]));
const raw = jpeg.decode(buf.subarray(start, end + 2), { useTArray: true });
const px = (x, y) => Array.from(raw.data.subarray((y * raw.width + x) * 4, (y * raw.width + x) * 4 + 4));
console.log('embedded jpeg dims:', raw.width, raw.height, 'corner:', px(0, 0), 'center:', px(Math.floor(raw.width / 2), Math.floor(raw.height / 2)));
let maxRed = 0;
for (let i = 0; i < raw.data.length; i += 4) maxRed = Math.max(maxRed, raw.data[i]);
console.log('max red channel:', maxRed);

// Huge dimension image (9000 px side) via jpeg-js
const big = jpeg.encode({ width: 9000, height: 100, data: Buffer.alloc(9000 * 100 * 4, 128) }, 80);
const huge = path.join(OUT, 'huge-9000x100.jpg');
fs.writeFileSync(huge, big.data);
await page.reload({ waitUntil: 'networkidle' });
await picker.setInputFiles(huge);
await page.waitForTimeout(800);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.waitForTimeout(2500);
console.log('huge error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()), 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// Unicode filename
const unicodeFile = path.join(OUT, 'café 图片 – test.png');
fs.copyFileSync(path.join(FIX, 'scene.png'), unicodeFile);
await page.reload({ waitUntil: 'networkidle' });
await picker.setInputFiles(unicodeFile);
await page.waitForTimeout(800);
console.log('unicode captions:', JSON.stringify(await captions()));
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
console.log('unicode PDF created OK');

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
