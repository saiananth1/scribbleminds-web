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
const picker = page.locator('input[type=file][data-picker]');

// Evidence 1: badge missing on phone-size.heic vs present on large jpg
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'phone-size.heic'), path.join(OUT, 'large-3000x2000.jpg')]);
await page.waitForTimeout(1500);
const rows = await page.locator('[data-list] > li').evaluateAll((els) => els.map((li) => ({
  text: li.textContent?.replace(/\s+/g, ' ').slice(0, 110),
  badge: !!li.querySelector('.pdf-scale-badge'),
})));
console.log('badge evidence:', JSON.stringify(rows, null, 2));
await page.screenshot({ path: path.join(OUT, 'bug-badge-heic-missing.png'), fullPage: true });

// Evidence 2: multi-page TIFF -> single page PDF, no note
await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'two-pages.tiff')]);
await page.waitForTimeout(800);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
const dlp = page.waitForEvent('download');
await page.getByRole('link', { name: /Download PDF/ }).click();
const dl = await dlp;
const saved = path.join(OUT, 'bug-multipage-tiff-single-page.pdf');
await dl.saveAs(saved);
const pdf = await PDFDocument.load(fs.readFileSync(saved));
console.log('two-pages.tiff -> downloaded PDF pages:', pdf.getPages().length, 'dims:', pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]));
await page.screenshot({ path: path.join(OUT, 'bug-multipage-tiff-single-page.png'), fullPage: true });

await browser.close();
