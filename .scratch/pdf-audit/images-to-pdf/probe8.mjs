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
const picker = page.locator('input[type=file][data-picker]');

await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
await picker.setInputFiles([path.join(FIX, 'scene.png')]);
await page.waitForTimeout(600);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 120000 });
const linkInfo = await page.getByRole('link', { name: /Download PDF/ }).evaluate((a) => ({ text: a.textContent?.trim(), download: a.getAttribute('download'), href: a.getAttribute('href')?.slice(0, 30), cls: a.className }));
console.log('link info:', JSON.stringify(linkInfo));

await picker.setInputFiles([path.join(FIX, 'rgb.jpg')]);
await page.waitForTimeout(700);
console.log('results hidden after add:', await page.locator('[data-results]').isHidden(), 'status:', JSON.stringify((await page.locator('[data-status]').textContent())?.trim()));

// 30 boundary
await page.reload({ waitUntil: 'networkidle' });
await picker.setInputFiles(Array.from({ length: 30 }, () => path.join(FIX, 'scene.png')));
await page.waitForTimeout(2500);
console.log('30 rows:', await page.locator('[data-list] > li').count(), 'error:', JSON.stringify((await page.locator('[data-error]').textContent())?.trim()));
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
await page.getByRole('link', { name: /Download PDF/ }).waitFor({ timeout: 180000 });
const dlp = page.waitForEvent('download');
await page.getByRole('link', { name: /Download PDF/ }).click();
const dl = await dlp;
const saved = path.join(OUT, 'thirty-pages.pdf');
await dl.saveAs(saved);
const pdf = await PDFDocument.load(fs.readFileSync(saved));
const infos = pdf.getPages().map((p) => {
  const xo = p.node.Resources()?.lookup(pdf.context.obj('XObject'));
  return { w: Math.round(p.getWidth()), h: Math.round(p.getHeight()), xo: xo ? xo.keys().length : 0 };
});
console.log('30-image PDF pages:', pdf.getPages().length, 'all have image:', infos.every((i) => i.xo > 0), 'first:', JSON.stringify(infos[0]));

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
