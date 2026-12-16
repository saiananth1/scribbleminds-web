import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:49911';
const browser = await chromium.launch();

async function trial(label, path, file, mime, button, waitMs = 90000) {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[${label}] console:`, m.text().slice(0, 200)); });
  page.on('pageerror', (e) => console.log(`[${label}] pageerror:`, String(e).slice(0, 300)));
  await page.goto(`${base}${path}`);
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: button, exact: true }).click();
  const start = Date.now();
  while (Date.now() - start < waitMs) {
    const state = await page.evaluate(() => ({
      status: document.querySelector('[data-status]')?.textContent ?? '',
      error: document.querySelector('[data-error]')?.textContent ?? '',
      downloads: document.querySelectorAll('a[download]').length,
      busy: document.querySelector('button[type=submit], [data-run]')?.disabled ?? null,
    })).catch((e) => ({ error: String(e).slice(0, 120) }));
    console.log(label, Math.round((Date.now() - start) / 1000) + 's', JSON.stringify(state).slice(0, 220));
    if (state.error || (state.status && state.status !== 'Processing your files…')) break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  await page.close();
}

const zipPath = fileURLToPath(new URL('../public/examples/zip-to-pdf/sample.zip', import.meta.url));
await trial('zip', '/pdf-tools/zip-to-pdf/', { name: 'sample.zip', mimeType: 'application/zip', buffer: await readFile(zipPath) }, null, 'Convert ZIP to PDFs');

const longHtml = `<!doctype html><html><body>${Array.from({ length: 3000 }, (_, i) => `<p>Line ${i + 1}</p>`).join('')}</body></html>`;
await trial('html-long', '/pdf-tools/html-to-pdf/', { name: 'long.html', mimeType: 'text/html', buffer: Buffer.from(longHtml) }, null, 'Convert HTML to PDF', 60000);

await browser.close();
