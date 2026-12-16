import { chromium } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

const base = 'http://127.0.0.1:49911';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 200)));
await page.goto(`${base}/pdf-tools/html-to-pdf/`);
const longHtml = `<!doctype html><html><body>${Array.from({ length: 3000 }, (_, i) => `<p>Line ${i + 1}</p>`).join('')}</body></html>`;
await page.locator('input[type=file]').setInputFiles({ name: 'long.html', mimeType: 'text/html', buffer: Buffer.from(longHtml) });
await page.getByRole('button', { name: 'Convert HTML to PDF', exact: true }).click();
const link = page.getByRole('link', { name: /Download PDF/ });
await link.first().waitFor({ state: 'visible', timeout: 60000 });
const [download] = await Promise.all([page.waitForEvent('download'), link.first().click()]);
const bytes = Buffer.from(await (await download.path()).slice(0, 0) || new Uint8Array(await (await download.path()).buffer));
const { readFile } = await import('node:fs/promises');
const pdf = await PDFDocument.load(await readFile((await download.path())));
console.log('pages:', pdf.getPageCount());
await browser.close();
