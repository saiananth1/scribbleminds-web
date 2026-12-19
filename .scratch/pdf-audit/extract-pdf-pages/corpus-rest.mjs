import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4321';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/extract-pdf-pages';
const DL = path.join(OUT, 'downloads');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));
await page.goto(`${BASE}/app/extract-pdf-pages/`);

async function load(name) {
  const hero = page.getByRole('button', { name: 'Choose PDF', exact: true });
  const trigger = (await hero.isVisible()) ? hero : page.locator('[data-pdf-reupload]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
  await chooser.setFiles(path.resolve(`${CORPUS}/${name}`));
  const bytes = fs.readFileSync(path.join(CORPUS, name));
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const count = doc.getPageCount();
  await page.locator('[data-status]').filter({ hasText: `${count} ${count === 1 ? 'page' : 'pages'}` }).waitFor({ timeout: 60000 });
  return count;
}

const results = [];
for (const name of ['acroform.pdf', 'attachment.pdf', 'images.pdf', 'tables.pdf', 'scanned.pdf', 'blank-mixed.pdf', 'one-page.pdf']) {
  const expected = await load(name);
  await page.getByRole('radio', { name: /One PDF/ }).check();
  await page.getByRole('button', { name: 'Select all', exact: true }).click();
  await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
  await page.locator('[data-downloads] a').first().waitFor({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), page.locator('[data-downloads] a').first().click()]);
  const file = path.join(DL, `corpus-${name.replace('.pdf', '')}-${download.suggestedFilename()}`);
  await download.saveAs(file);
  const out = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false, ignoreEncryption: true });
  results.push({ name, expectedPages: expected, outputPages: out.getPageCount(), suggested: download.suggestedFilename(), ok: out.getPageCount() === expected });
}
console.log(JSON.stringify({ results, consoleErrors }, null, 2));
await browser.close();
