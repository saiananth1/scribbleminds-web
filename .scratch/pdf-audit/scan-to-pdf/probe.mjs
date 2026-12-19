import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => logs.push(`console.${msg.type()}: ${msg.text()}`));
page.on('pageerror', (err) => logs.push(`pageerror: ${err.message}`));
page.on('requestfailed', (req) => logs.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`));

await page.goto(`${BASE}/pdf-tools/scan-to-pdf/`);
await page.evaluate(() => document.fonts.ready.then(() => undefined));
console.log('title:', await page.title());
console.log('workspaces:', await page.locator('[data-pdf-workspace]').count());
console.log('paper:', await page.locator('[data-paper]').inputValue());
console.log('orientation default:', await page.locator('[data-orientation]').inputValue());
console.log('margin default:', await page.locator('[data-fit-margin]').inputValue());

await page.locator('input[data-picker]').setInputFiles([
  'tests/fixtures/image-tools/rgb.jpg',
  'tests/fixtures/image-tools/scene.png',
  'tests/fixtures/image-tools/oriented.jpg',
]);
await page.waitForTimeout(300);
console.log('status:', await page.locator('[data-status]').textContent());
console.log('rows:', await page.locator('[data-list] > li').allTextContents());
console.log('run disabled:', await page.locator('[data-run]').isDisabled());
console.log('paper after add:', await page.locator('[data-paper]').inputValue());

// save with fit
await page.locator('[data-paper]').selectOption('fit');
await page.locator('[data-run]').click();
await page.locator('[data-results]:not([hidden])').waitFor({ timeout: 60000 });
console.log('result text:', await page.locator('[data-results]').innerText());
const link = page.getByRole('link', { name: /Download PDF/ });
console.log('download links:', await link.count());
const [download] = await Promise.all([page.waitForEvent('download'), link.first().click()]);
console.log('filename:', download.suggestedFilename());
const path = await download.path();
const { PDFDocument } = await import('pdf-lib');
const bytes = await (await import('node:fs/promises')).readFile(path);
const pdf = await PDFDocument.load(bytes);
console.log('pages:', pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]));

// margins control effect on A4
await page.locator('[data-paper]').selectOption('a4');
await page.locator('[data-fit-margin]').selectOption('large');
await page.locator('[data-run]').click();
await page.locator('[data-results]:not([hidden])').waitFor({ timeout: 60000 });
const [d2] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download PDF/ }).first().click()]);
const b2 = await (await import('node:fs/promises')).readFile(await d2.path());
const p2 = await PDFDocument.load(b2);
console.log('a4+large margin pages:', p2.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]));

console.log('LOGS:', logs);
await browser.close();
