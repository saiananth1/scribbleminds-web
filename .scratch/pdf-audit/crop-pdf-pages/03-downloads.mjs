// Download verification for /app/crop-pdf-pages/ across the corpus.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const results = [];
const errors = [];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

async function goto() {
  await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});
}
async function uploadPath(path, name) {
  await page.locator('[data-picker]').setInputFiles(name ? { name, mimeType: 'application/pdf', buffer: await readFile(path) } : path);
  await page.waitForSelector('[data-list] > li', { timeout: 30000 });
  await page.waitForTimeout(500);
}
async function setMargins(m) {
  for (const [side, value] of Object.entries(m)) await page.locator(`[data-margin="${side}"]`).fill(String(value));
}
async function runAndDownload(saveAs) {
  await page.locator('[data-run]').click();
  await page.waitForSelector('[data-downloads] a[download]', { timeout: 60000 });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-downloads] a[download]').click(),
  ]);
  const saved = `${OUT}${saveAs}`;
  await download.saveAs(saved);
  return { filename: download.suggestedFilename(), failure: await download.failure(), saved };
}
function visibleBox(p) {
  const crop = p.getCropBox();
  const media = p.getMediaBox();
  const x = Math.max(crop.x, media.x);
  const y = Math.max(crop.y, media.y);
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x;
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media;
}
function expectedCropBox(p, m) {
  const { x, y, width, height } = visibleBox(p);
  const rotation = ((Math.round(p.getRotation().angle / 90) * 90) % 360 + 360) % 360;
  const [west, south, east, north] = {
    0: [m.left, m.bottom, m.right, m.top],
    90: [m.top, m.left, m.bottom, m.right],
    180: [m.right, m.top, m.left, m.bottom],
    270: [m.bottom, m.right, m.top, m.left],
  }[rotation];
  return { x: x + width * west / 100, y: y + height * south / 100, width: width * (1 - (west + east) / 100), height: height * (1 - (south + north) / 100) };
}
const close = (a, b) => Math.abs(a - b) <= 0.05;

async function cropFixture(name, margins, opts = {}) {
  await goto();
  await uploadPath(`${CORPUS}/${name}`);
  const before = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-list] > li').length,
    scope: [...document.querySelectorAll('[data-crop-scope]')].map(r => `${r.value}:${r.disabled ? 'disabled' : 'enabled'}`),
  }));
  if (opts.uncheck) {
    for (const n of opts.uncheck) await page.getByRole('checkbox', { name: `Select page ${n}` }).uncheck();
  }
  await setMargins(margins);
  const dl = await runAndDownload(`download-${name.replace('.pdf', '')}-${opts.tag ?? 'all'}.pdf`);
  const original = await PDFDocument.load(await readFile(`${CORPUS}/${name}`));
  const cropped = await PDFDocument.load(await readFile(dl.saved));
  const pages = cropped.getPages();
  const mismatches = [];
  for (const [i, p] of pages.entries()) {
    const isCropped = !opts.uncheck?.includes(i + 1);
    const exp = isCropped ? expectedCropBox(original.getPage(i), margins) : visibleBox(original.getPage(i));
    const act = p.getCropBox();
    if (!(close(exp.x, act.x) && close(exp.y, act.y) && close(exp.width, act.width) && close(exp.height, act.height))) {
      mismatches.push({ page: i + 1, expected: exp, actual: { x: act.x, y: act.y, width: act.width, height: act.height } });
    }
  }
  results.push({
    name, tag: opts.tag ?? 'all', before, filename: dl.filename, failure: dl.failure,
    originalPages: original.getPageCount(), outputPages: pages.length,
    rotations: original.getPages().map(p => p.getRotation().angle),
    mismatches,
  });
}

const M = { top: 10, right: 5, bottom: 15, left: 20 };
for (const name of ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'blank-mixed.pdf', 'sixty-pages.pdf']) {
  await cropFixture(name, M);
}

// Only checked pages are cropped; unchecked pages keep their box.
await cropFixture('simple-3p.pdf', { top: 25, right: 0, bottom: 0, left: 0 }, { uncheck: [2], tag: 'page2-unchecked' });

// Boundary values: exactly 95% combined leaves 5%.
await cropFixture('simple-3p.pdf', { top: 47.5, right: 0, bottom: 47.5, left: 0 }, { tag: 'boundary-95' });
await cropFixture('mixed-sizes.pdf', { top: 0, right: 95, bottom: 0, left: 0 }, { tag: 'single-95' });
// Decimal margin.
await cropFixture('simple-3p.pdf', { top: 0.1, right: 0, bottom: 0, left: 0 }, { tag: 'decimal-0.1' });

// Over-constrained opposed pair must be rejected at submit.
await goto();
await uploadPath(`${CORPUS}/simple-3p.pdf`);
await setMargins({ top: 60, bottom: 40, right: 0, left: 0 });
await page.locator('[data-run]').click();
await page.waitForTimeout(700);
results.push({ name: 'simple-3p.pdf', tag: 'overconstrained-submit', error: await page.locator('[data-error]').textContent(), downloads: await page.locator('[data-downloads] > li').count() });

// More than 100 pages: generate a 101-page fixture.
const big = await PDFDocument.create();
for (let i = 0; i < 101; i++) big.addPage([200, 200]);
const bigBytes = await big.save();
await goto();
await page.locator('[data-picker]').setInputFiles({ name: 'pages-101.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bigBytes) });
await page.waitForTimeout(2500);
results.push({ name: 'pages-101.pdf (generated)', tag: 'page-limit', status: await page.locator('[data-status]').textContent(), error: await page.locator('[data-error]').textContent(), controlsHidden: await page.locator('[data-controls]').evaluate(el => el.hidden) });

await browser.close();
await writeFile(`${OUT}03-downloads.json`, JSON.stringify({ results, errors }, null, 2));
for (const r of results) console.log(JSON.stringify(r));
console.log('ERRORS:', errors);
