// Control coverage for /app/crop-pdf-pages/ (desktop 1440x1000).
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const log = [];
const issues = [];
function record(name, value) { log.push({ name, value }); }
function fail(name, detail) { issues.push({ name, detail }); record(name, `FAIL: ${detail}`); }

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

const snap = () => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const vis = (el) => Boolean(el) && !el.hidden && el.offsetParent !== null;
  return {
    status: q('[data-status]')?.textContent?.trim() ?? '',
    error: q('[data-error]')?.textContent?.trim() ?? '',
    rows: document.querySelectorAll('[data-list] > li').length,
    checked: document.querySelectorAll('[data-list] input[type=checkbox]:checked').length,
    controlsHidden: q('[data-controls]')?.hidden ?? null,
    runDisabled: q('[data-run]')?.disabled ?? null,
    runHidden: q('[data-run]')?.offsetParent === null,
    selectAllDisabled: q('[data-select-all]')?.disabled ?? null,
    selectNoneDisabled: q('[data-select-none]')?.disabled ?? null,
    scope: [...document.querySelectorAll('[data-crop-scope]')].map(r => `${r.value}:${r.checked ? 'on' : 'off'}${r.disabled ? ':disabled' : ''}`),
    zoom: q('[data-zoom]')?.textContent?.trim() ?? '',
    maskVisible: vis(q('[data-crop-mask]')),
    maskInset: q('[data-crop-mask]')?.style.inset ?? '',
    warning: q('[data-crop-warning]')?.hidden ? '' : (q('[data-crop-warning]')?.textContent ?? ''),
    kept: q('[data-crop-kept]')?.textContent?.trim() ?? '',
    guideHint: q('[data-crop-guide-hint]')?.textContent?.trim() ?? '',
    summary: q('[data-crop-summary]')?.textContent?.trim() ?? '',
    margins: [...document.querySelectorAll('[data-margin]')].map(i => `${i.dataset.margin}=${i.value}`),
    resultsHidden: q('[data-results]')?.hidden ?? null,
    downloadCount: document.querySelectorAll('[data-downloads] > li').length,
    previewStatus: q('[data-preview-status]')?.textContent?.trim() ?? '',
  };
});

async function goto() {
  await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
  // Dev-server toolbar overlays the lower-left controls; it is not part of the product.
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});
}
async function upload(name) {
  await page.locator('[data-picker]').setInputFiles(`${CORPUS}/${name}`);
  await page.waitForSelector('[data-list] > li', { timeout: 20000 });
  await page.waitForTimeout(400);
}
async function margin(side, value) {
  await page.locator(`[data-margin="${side}"]`).fill(value);
  await page.waitForTimeout(80);
}
async function marginRaw(side, text) {
  const loc = page.locator(`[data-margin="${side}"]`);
  await loc.click();
  await loc.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
  await page.waitForTimeout(120);
  return loc.inputValue();
}

await goto();
record('initial', await snap());

// 1. Primary action before any file is open: hidden panel means the enabled
// button is unreachable, so record the state instead of clicking it.
record('initial-run-state', await snap());

// 2. Choose PDF through the real file chooser.
await goto();
const chooserPromise = page.waitForEvent('filechooser');
await page.locator('[data-choose]').click();
const chooser = await chooserPromise;
await chooser.setFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li', { timeout: 20000 });
await page.waitForTimeout(600);
record('after-upload-simple-3p', await snap());

// 3. Thumbnail preview buttons (studio rail).
await page.getByRole('button', { name: 'Preview page 2' }).click();
await page.waitForTimeout(500);
record('preview-page-2', await snap());

// 4. Zoom controls + bounds.
for (const sel of ['[data-zoom-out]', '[data-zoom-in]', '[data-zoom-in]', '[data-zoom-fit]']) {
  await page.locator(sel).click();
  await page.waitForTimeout(250);
}
record('zoom-after-mixed', await snap());
for (let i = 0; i < 30; i++) {
  const btn = page.locator('[data-zoom-out]');
  if (await btn.isDisabled()) break;
  await btn.click();
}
await page.waitForTimeout(300);
record('zoom-min', await snap());
for (let i = 0; i < 30; i++) {
  const btn = page.locator('[data-zoom-in]');
  if (await btn.isDisabled()) break;
  await btn.click();
}
await page.waitForTimeout(300);
record('zoom-max', await snap());

// 5. Page checkboxes + select all/clear.
await page.locator('[data-select-none]').click();
await page.waitForTimeout(300);
record('clear-pages', await snap());
await page.locator('[data-select-all]').click();
await page.waitForTimeout(300);
record('select-all-pages', await snap());
await page.locator('[data-list] input[type=checkbox]').first().uncheck();
await page.waitForTimeout(200);
record('uncheck-page-1', await snap());

// 6. Scope radios.
await page.locator('[data-crop-scope="all"]').check();
await page.waitForTimeout(300);
record('scope-all', await snap());
await page.locator('[data-crop-scope="selected"]').check();
await page.waitForTimeout(300);
record('scope-selected', await snap());

// 7. Margin inputs: valid and invalid values.
await margin('top', '10');
record('margin-top-10', await snap());
await margin('right', '5');
await margin('bottom', '15');
await margin('left', '20');
record('margin-all-valid', await snap());
await margin('top', '-5');
record('margin-negative', await snap());
await margin('top', '96');
record('margin-96', await snap());
await margin('top', '');
record('margin-empty', await snap());
await margin('top', '60');
await margin('bottom', '50');
record('margin-overconstrained', await snap());
record('margin-exponent-typed', await marginRaw('top', '1e2'));
record('margin-exponent-100', await snap());
record('margin-fullwidth-typed', await marginRaw('top', '０'));
record('margin-fullwidth-zero', await snap());
await margin('top', '12.500000000000000001');
record('margin-long-decimal', await snap());
record('margin-letters-typed', await marginRaw('top', 'abc'));
record('margin-letters', await snap());

// 8. Reset crop.
await margin('top', '10');
await page.locator('[data-crop-reset]').click();
await page.waitForTimeout(200);
record('reset-crop', await snap());

// 9. Run with zero margins.
await page.locator('[data-run]').click();
await page.waitForTimeout(500);
record('run-zero-margins', await snap());

// 10. Run with no pages checked.
await page.locator('[data-select-none]').click();
await margin('top', '10');
await page.locator('[data-run]').click();
await page.waitForTimeout(500);
record('run-no-pages', await snap());

// 11. Valid run + download.
await page.locator('[data-select-all]').click();
await margin('top', '10');
await margin('right', '5');
await margin('bottom', '15');
await margin('left', '20');
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]', { timeout: 20000 });
await page.waitForTimeout(300);
record('run-success', await snap());
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-downloads] a[download]').click(),
]);
const saved = `${OUT}download-simple-3p-cropped.pdf`;
await download.saveAs(saved);
record('download', { filename: download.suggestedFilename(), failure: await download.failure(), saved });
const bytes = await (await import('node:fs/promises')).readFile(saved);
const restored = await PDFDocument.load(bytes);
record('download-pages', restored.getPageCount());
record('download-cropboxes', restored.getPages().map(p => {
  const c = p.getCropBox();
  return { x: c.x, y: c.y, width: c.width, height: c.height };
}));

// 12. Editing after a result clears it.
await margin('top', '11');
await page.waitForTimeout(200);
record('edit-after-result', await snap());

// 13. Upload again opens the picker.
const rechooser = page.waitForEvent('filechooser');
await page.locator('[data-pdf-reupload]').click();
const rc = await rechooser;
await rc.setFiles(`${CORPUS}/one-page.pdf`);
await page.waitForTimeout(1200);
record('reupload-one-page', await snap());

// 14. App reset control.
await page.locator('[data-app-reset]').click();
await page.waitForTimeout(600);
record('app-reset', await snap());

// 15. Drop zone with a real File payload.
await goto();
await page.waitForSelector('[data-choose]:not([disabled])');
const b64 = (await (await import('node:fs/promises')).readFile(`${CORPUS}/simple-3p.pdf`)).toString('base64');
await page.evaluate(async (base64) => {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const file = new File([bytes], 'dropped.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const drop = document.querySelector('[data-drop]');
  drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, b64);
await page.waitForTimeout(2000);
record('drop-upload', await snap());

// 16. Clear selection.
if (await page.locator('[data-clear]').isVisible()) {
  await page.locator('[data-clear]').click();
  await page.waitForTimeout(400);
  record('clear-selection', await snap());
} else {
  fail('clear-selection', 'Clear selection was not visible after the drop upload');
}

await page.screenshot({ path: `${OUT}controls-final.png` });
await browser.close();
await writeFile(`${OUT}02-controls.json`, JSON.stringify({ log, issues, errors }, null, 2));
for (const entry of log) console.log(entry.name, '=>', typeof entry.value === 'object' ? JSON.stringify(entry.value) : entry.value);
console.log('ERRORS:', errors);
console.log('ISSUES:', issues);
