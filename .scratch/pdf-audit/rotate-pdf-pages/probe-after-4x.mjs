// After the 4x "nothing to save" error, a further turn must save normally.
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.resolve('.scratch/pdf-edge-corpus/files');
const WS = '[data-pdf-workspace="rotate"]';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const events = [];
page.on('pageerror', (error) => events.push(String(error)));
page.on('console', (message) => { if (message.type() === 'error') events.push(message.text()); });
await page.goto(`${BASE}/pdf-tools/rotate-pdf-pages/`, { waitUntil: 'domcontentloaded' });
await page.locator(`${WS} [data-picker]`).setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.waitForFunction((selector) => document.querySelector(selector).querySelector('[data-list]').children.length > 0, WS, { timeout: 90000 });
await page.locator(`${WS} [data-select-all]`).click();
for (let index = 0; index < 4; index += 1) await page.locator(`${WS} [data-rotate="90"]`).click();
await page.locator(`${WS} [data-run]`).click();
await page.waitForTimeout(800);
const firstError = await page.locator(`${WS} [data-error]`).textContent();
const firstStatus = await page.locator(`${WS} [data-status]`).textContent();
const resultsHidden = await page.locator(`${WS} [data-results]`).getAttribute('hidden');
await page.locator(`${WS} [data-rotate="90"]`).click();
await page.locator(`${WS} [data-run]`).click();
await page.waitForFunction((selector) => {
  const ws = document.querySelector(selector);
  return !ws.querySelector('[data-results]').hidden && ws.querySelectorAll('[data-downloads] a').length > 0 || ws.querySelector('[data-error]').textContent.trim();
}, WS, { timeout: 120000 });
const errorAfter = await page.locator(`${WS} [data-error]`).textContent();
const [download] = errorAfter ? [] : await Promise.all([
  page.waitForEvent('download', { timeout: 30000 }),
  page.locator(`${WS} [data-downloads] a`).first().click(),
]);
const rotations = download ? (await PDFDocument.load(fs.readFileSync(await download.path()))).getPages().map((p) => p.getRotation().angle) : [];
console.log(JSON.stringify({ firstError, firstStatus, resultsHidden, errorAfter, secondFilename: download?.suggestedFilename(), rotations, events }, null, 1));
await context.close();
await browser.close();
