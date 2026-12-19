import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await page.goto('http://127.0.0.1:4361/pdf-tools/scan-to-pdf/');
await page.locator('input[data-picker]').setInputFiles(['tests/fixtures/image-tools/rgb.jpg','tests/fixtures/image-tools/scene.png','tests/fixtures/image-tools/oriented.jpg']);
await page.locator('[data-paper]').selectOption('fit');
await page.locator('[data-run]').click();
await page.locator('[data-results]:not([hidden])').waitFor({ timeout: 90000 });
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').first().click()]);
const bytes = await readFile(await download.path());
await writeFile('.scratch/pdf-audit/scan-to-pdf/sample-fit.pdf', bytes);
await browser.close();
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const pdf = await task.promise;
console.log('pdfjs pages:', pdf.numPages);
for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i); console.log(i, p.view.map(n=>Math.round(n*100)/100), 'rotate', p.rotate); }
