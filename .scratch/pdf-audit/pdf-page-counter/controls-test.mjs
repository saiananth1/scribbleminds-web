import { chromium } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const FIXTURES = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const routeArg = process.argv[2] ?? 'app';
const route = routeArg === 'landing' ? '/pdf-tools/pdf-page-counter/' : '/app/pdf-page-counter/';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (!['debug', 'log', 'info'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''}`);
  if (!ok) failures.push(`${name} :: ${detail}`);
};

const state = () => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const meta = q('[data-wb-meta]');
  const err = q('[data-wb-error]');
  const table = q('.wb-table');
  return {
    stage: q('.wb-shell')?.getAttribute('data-wb-stage'),
    meta: meta && !meta.hidden ? meta.textContent.trim() : '',
    error: err && !err.hidden ? err.textContent.trim() : '',
    table: table ? table.textContent.replace(/\s+/g, ' ').trim() : '',
    fileLabel: q('[data-wb-file-label]')?.textContent.trim() ?? '',
    zoom: q('.preview-zoom-value')?.textContent.trim() ?? [...document.querySelectorAll('.preview-zoom-button')].map(b => b.textContent.trim()).join('|'),
    pages: document.querySelectorAll('.preview-pages .preview-page, .preview-pages [data-page-number], .preview-pages canvas').length,
    outputChildren: q('[data-wb-output]')?.children.length ?? 0,
  };
});

const waitMeta = async (text) => {
  await page.waitForFunction((t) => {
    const meta = document.querySelector('[data-wb-meta]');
    return meta && !meta.hidden && meta.textContent.trim().startsWith(t);
  }, text, { timeout: 30000 });
};
const waitError = async (text) => {
  await page.waitForFunction((t) => {
    const err = document.querySelector('[data-wb-error]');
    return err && !err.hidden && err.textContent.includes(t);
  }, text, { timeout: 30000 });
};

await page.goto(BASE + route, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, 'simple-3p.pdf'));
await waitMeta('3 pages');
await page.waitForTimeout(600);
let s = await state();
check('initial file select shows 3 pages', s.meta === '3 pages.' && /Pages ?3/.test(s.table), JSON.stringify(s.table));
check('file label shows name', s.fileLabel.includes('simple-3p.pdf'), s.fileLabel);

// Run button
await page.locator('[data-wb-run]').click();
await waitMeta('3 pages');
await page.waitForTimeout(400);
s = await state();
check('run button reruns with same count', s.meta === '3 pages.' && /Pages ?3/.test(s.table), JSON.stringify(s.meta));

// Zoom controls
const zoomBefore = await page.locator('.preview-zoom-button').first().locator('..').innerText().catch(() => '');
const zoomTextBefore = await page.evaluate(() => [...document.querySelectorAll('.preview-zoom-button, .preview-zoom-value, [data-zoom-label]')].map(e => e.textContent.trim()).join(' '));
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(400);
const zoomTextAfterPlus = await page.evaluate(() => [...document.querySelectorAll('.preview-zoom-button, .preview-zoom-value, [data-zoom-label]')].map(e => e.textContent.trim()).join(' '));
check('zoom + changes zoom state', zoomTextAfterPlus !== zoomTextBefore, `${zoomTextBefore} -> ${zoomTextAfterPlus}`);
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForTimeout(400);
const zoomTextAfterMinus = await page.evaluate(() => [...document.querySelectorAll('.preview-zoom-button, .preview-zoom-value, [data-zoom-label]')].map(e => e.textContent.trim()).join(' '));
check('zoom − changes zoom state', zoomTextAfterMinus !== zoomTextAfterPlus, `${zoomTextAfterPlus} -> ${zoomTextAfterMinus}`);
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(300);
const zoomTextBeforeFit = await page.evaluate(() => [...document.querySelectorAll('.preview-zoom-button, .preview-zoom-value, [data-zoom-label]')].map(e => e.textContent.trim()).join(' '));
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForTimeout(400);
const zoomTextAfterFit = await page.evaluate(() => [...document.querySelectorAll('.preview-zoom-button, .preview-zoom-value, [data-zoom-label]')].map(e => e.textContent.trim()).join(' '));
check('zoom Fit changes zoom state', zoomTextAfterFit !== zoomTextBeforeFit, `${zoomTextBeforeFit} -> ${zoomTextAfterFit}`);
check('no console errors after zoom', logs.length === 0, logs.join(' || '));

// Replace file via input: sixty-pages
await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, 'sixty-pages.pdf'));
await waitMeta('60 pages');
await page.waitForTimeout(600);
s = await state();
check('replace file updates count to 60', s.meta === '60 pages.' && /Pages ?60/.test(s.table), JSON.stringify(s.meta));

// Replace with invalid file: old count must disappear, error shown
await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, 'corrupt.pdf'));
await waitError('Could not read');
await page.waitForTimeout(500);
s = await state();
check('invalid replacement shows error', s.error.includes('Could not read "corrupt.pdf"'), s.error);
check('invalid replacement hides old count', !s.meta && !/Pages ?\d/.test(s.table), JSON.stringify({ meta: s.meta, table: s.table }));

// Valid again after invalid
await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, 'twelve-pages.pdf'));
await waitMeta('12 pages');
await page.waitForTimeout(500);
s = await state();
check('valid after invalid recovers 12 pages', s.meta === '12 pages.' && !s.error);

// Upload again control
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  page.getByRole('button', { name: 'Upload again' }).click(),
]);
await chooser.setFiles(path.join(FIXTURES, 'one-page.pdf'));
await waitMeta('1 page');
await page.waitForTimeout(500);
s = await state();
check('Upload again replaces file with 1 page', s.meta === '1 page.' && /Pages ?1/.test(s.table), JSON.stringify(s.meta));

// Drop path: drag & drop images.pdf onto drop zone
const dropZone = page.locator('[data-wb-drop]');
const buffer = (await import('node:fs')).readFileSync(path.join(FIXTURES, 'images.pdf'));
const b64 = buffer.toString('base64');
await page.evaluate(async ({ b64 }) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const file = new File([bytes], 'images.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const target = document.querySelector('[data-wb-drop]');
  target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, { b64 });
await waitMeta('2 pages');
await page.waitForTimeout(500);
s = await state();
check('drag & drop counts 2 pages', s.meta === '2 pages.' && /Pages ?2/.test(s.table), JSON.stringify(s.meta));

// Reset tool control
const resetVisible = await page.getByRole('button', { name: 'Reset tool' }).isVisible().catch(() => false);
if (resetVisible) {
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await page.waitForTimeout(500);
  s = await state();
  check('Reset tool clears workspace', !s.meta && !s.error && (s.stage === 'app-empty' || s.stage === 'landing'), JSON.stringify({ stage: s.stage, meta: s.meta, error: s.error, fileLabel: s.fileLabel }));
  // Reselect same file after reset
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIXTURES, 'simple-3p.pdf'));
  await waitMeta('3 pages');
  await page.waitForTimeout(400);
  s = await state();
  check('same file reselects after reset', s.meta === '3 pages.');
} else {
  check('Reset tool control present', false, 'not visible');
}

const hardLogs = logs.filter((l) => !l.startsWith('console.warning'));
check('no console errors/pageerrors/failed requests in whole flow', hardLogs.length === 0, hardLogs.join(' || '));
console.log('warnings seen:', logs.filter((l) => l.startsWith('console.warning')));
await page.screenshot({ path: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/controls-${routeArg}-final.png`, fullPage: true });
console.log('\nFAILURES:', failures.length ? failures : 'none');
await browser.close();
