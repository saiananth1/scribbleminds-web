// Landing route /pdf-tools/crop-pdf-pages/ functional pass.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const log = [];
const errors = [];
const rec = (name, value) => { log.push({ name, value }); console.log(name, '=>', JSON.stringify(value)); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

await page.goto(`${BASE}/pdf-tools/crop-pdf-pages/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});
rec('title', await page.title());

// FAQ disclosure.
const faq = page.locator('details.faq-item').nth(1);
rec('faq-open-before', await faq.evaluate(el => el.open));
await faq.locator('summary').click();
rec('faq-open-after', await faq.evaluate(el => el.open));
rec('faq-text', (await faq.textContent()).trim().replace(/\s+/g, ' ').slice(0, 160));

// Valid file via the real chooser.
const chooserPromise = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
await (await chooserPromise).setFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(700);
rec('after-upload', await page.evaluate(() => ({
  status: document.querySelector('[data-status]')?.textContent,
  checked: document.querySelectorAll('[data-list] input:checked').length,
  rows: document.querySelectorAll('[data-list] > li').length,
  scope: [...document.querySelectorAll('[data-crop-scope]')].map(r => `${r.value}:${r.checked}`),
  clearLabel: document.querySelector('[data-select-none]')?.textContent,
  zoom: document.querySelector('[data-zoom]')?.textContent,
})));

// Run with no page selected.
await page.locator('[data-run]').click();
await page.waitForTimeout(500);
rec('run-no-pages', { error: await page.locator('[data-error]').textContent(), downloads: await page.locator('[data-downloads] > li').count() });

// Check page 1 and run with zero margins.
await page.getByRole('checkbox', { name: 'Select page 1' }).check();
await page.locator('[data-run]').click();
await page.waitForTimeout(500);
rec('run-zero-margins', { error: await page.locator('[data-error]').textContent() });

// Margin then crop.
await page.locator('[data-margin="top"]').fill('10');
await page.waitForTimeout(200);
rec('guide-visible', await page.locator('[data-crop-mask]').isVisible());
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]', { timeout: 30000 });
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-downloads] a[download]').click()]);
const saved = `${OUT}landing-simple-3p-cropped.pdf`;
await download.saveAs(saved);
const cropped = await PDFDocument.load(await readFile(saved));
rec('landing-download', {
  filename: download.suggestedFilename(),
  pages: cropped.getPageCount(),
  cropboxes: cropped.getPages().map(p => { const c = p.getCropBox(); return [c.x, c.y, c.width, c.height]; }),
});
await page.screenshot({ path: `${OUT}landing-result.png` });

// Invalid inputs.
async function chooseFile(path, name, mimeType) {
  await page.goto(`${BASE}/pdf-tools/crop-pdf-pages/`, { waitUntil: 'networkidle' });
  await page.locator('[data-picker]').setInputFiles(name ? { name, mimeType, buffer: await readFile(path) } : path);
  await page.waitForTimeout(1500);
  return page.evaluate(() => ({ error: document.querySelector('[data-error]')?.textContent, status: document.querySelector('[data-status]')?.textContent, rows: document.querySelectorAll('[data-list] > li').length }));
}
rec('invalid-txt', await chooseFile(`${CORPUS}/unicode.txt`));
rec('invalid-corrupt-pdf', await chooseFile(`${CORPUS}/corrupt.pdf`));
rec('invalid-protected-pdf', await chooseFile(`${CORPUS}/protected.pdf`));
// 21 MB file (valid PDF padded past the 20 MB limit).
const pad = Buffer.concat([await readFile(`${CORPUS}/simple-3p.pdf`), Buffer.alloc(21 * 1024 * 1024)]);
const bigPath = `${OUT}oversize.pdf`;
await writeFile(bigPath, pad);
rec('invalid-oversize', await chooseFile(bigPath));

await browser.close();
await writeFile(`${OUT}06-landing.json`, JSON.stringify({ log, errors }, null, 2));
console.log('ERRORS:', errors);
