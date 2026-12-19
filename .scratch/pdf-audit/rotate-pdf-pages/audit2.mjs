// Second pass: boundary and interaction edges for rotate-pdf-pages.
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.resolve('.scratch/pdf-edge-corpus/files');
const OUT = path.resolve('.scratch/pdf-audit/rotate-pdf-pages');
const FIXTURES = path.join(OUT, 'fixtures');
const WS = '[data-pdf-workspace="rotate"]';

const failures = [];
const observations = [];
const eventLog = [];
function obs(scope, key, value) { observations.push({ scope, key, value }); }
function fail(fixture, title, expected, actual) { failures.push({ fixture, title, expected, actual }); }
async function snap(page, name) {
  const file = path.join(OUT, `bug-${name.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()}.png`);
  await page.screenshot({ path: file }).catch(() => {});
  return file;
}
async function readRotations(filePath) {
  const doc = await PDFDocument.load(fs.readFileSync(filePath));
  return { pageCount: doc.getPageCount(), rotations: doc.getPages().map((page) => page.getRotation().angle), sizes: doc.getPages().map((page) => page.getSize()) };
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) eventLog.push({ kind: `console.${message.type()}`, text: message.text() }); });
page.on('pageerror', (error) => eventLog.push({ kind: 'pageerror', text: String(error) }));
page.on('requestfailed', (request) => eventLog.push({ kind: 'requestfailed', url: request.url(), text: request.failure()?.errorText }));

async function gotoApp() { await page.goto(`${BASE}/pdf-tools/rotate-pdf-pages/`, { waitUntil: 'domcontentloaded' }); }
async function state() {
  return page.evaluate((selector) => {
    const ws = document.querySelector(selector);
    return {
      error: ws.querySelector('[data-error]')?.textContent.trim() ?? '',
      status: ws.querySelector('[data-status]')?.textContent.trim() ?? '',
      controlsHidden: ws.querySelector('[data-controls]')?.hidden ?? null,
      rows: [...ws.querySelectorAll('[data-list] > li')].map((row) => ({
        text: row.textContent.replace(/\s+/g, ' ').trim(),
        checked: row.querySelector('input[type=checkbox]')?.checked ?? null,
      })),
      rotate: [...ws.querySelectorAll('[data-rotate]')].map((button) => ({ angle: button.dataset.rotate, disabled: button.disabled })),
      previewHidden: ws.querySelector('[data-preview-drawer]')?.hidden ?? null,
      aspects: [...ws.querySelectorAll('[data-stage] [data-page-index]')].map((sheet) => sheet.style.aspectRatio),
      zoom: ws.querySelector('[data-zoom]')?.textContent ?? '',
      heroClearHidden: ws.querySelector('[data-clear]')?.hidden ?? null,
    };
  }, WS);
}
async function upload(file) { await page.locator(`${WS} [data-picker]`).setInputFiles(file); }
async function settle(timeout = 90000) {
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    if (!ws) return false;
    if (ws.querySelector('[data-controls]')?.getAttribute('aria-busy') === 'true') return false;
    const list = ws.querySelector('[data-list]');
    const error = ws.querySelector('[data-error]');
    return (list && list.children.length > 0) || (error && error.textContent.trim().length > 0);
  }, WS, { timeout });
}
async function open(file) { await upload(file); await settle(); return state(); }
async function turn(angle, times = 1) {
  for (let index = 0; index < times; index += 1) await page.locator(`${WS} [data-rotate="${angle}"]`).click();
}
async function save() {
  await page.locator(`${WS} [data-run]`).click();
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    const results = ws.querySelector('[data-results]');
    const error = ws.querySelector('[data-error]');
    return (!results.hidden && ws.querySelectorAll('[data-downloads] a').length > 0) || (error && error.textContent.trim());
  }, WS, { timeout: 120000 });
  const current = await state();
  if (current.error) return { error: current.error };
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.locator(`${WS} [data-downloads] a`).first().click(),
  ]);
  return { filename: download.suggestedFilename(), ...(await readRotations(await download.path())) };
}
function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// ---------- 100-page boundary accepted, 101 rejected (already in pass 1)
{
  const doc = await PDFDocument.create();
  for (let index = 0; index < 100; index += 1) doc.addPage([200, 300]);
  const file = path.join(FIXTURES, '100-pages.pdf');
  fs.writeFileSync(file, await doc.save());
  await gotoApp();
  const opened = await open(file);
  if (opened.rows.length !== 100) fail('edge:100-pages', '100-page PDF is not accepted', '100 rows', String(opened.rows.length));
  await page.locator(`${WS} [data-select-all]`).click();
  await turn('90');
  const saved = await save();
  if (saved.error) fail('edge:100-pages', '100-page save fails', 'download', saved.error);
  else if (!saved.rotations.every((angle) => angle === 90)) fail('edge:100-pages', '100-page output wrong', 'all 90', JSON.stringify(saved.rotations));
  else obs('edge:100-pages', 'ok', saved.rotations.length);
}

// ---------- 0-page PDF rejected
{
  const doc = await PDFDocument.create();
  const file = path.join(FIXTURES, '0-pages.pdf');
  fs.writeFileSync(file, await doc.save());
  await gotoApp();
  const opened = await open(file);
  obs('edge:0-pages', 'result', { error: opened.error, rows: opened.rows.length });
  if (!opened.error) fail('edge:0-pages', '0-page PDF shows no error', 'a clear error', JSON.stringify(opened));
}

// ---------- Drop two PDFs and a non-PDF
async function dropFiles(files) {
  const payload = files.map(({ name, filePath, type }) => ({ name, type, data: fs.readFileSync(filePath).toString('base64') }));
  await page.evaluate(({ selector, payload }) => {
    const transfer = new DataTransfer();
    for (const entry of payload) {
      const binary = atob(entry.data);
      const array = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) array[index] = binary.charCodeAt(index);
      transfer.items.add(new File([array], entry.name, { type: entry.type }));
    }
    const target = document.querySelector(`${selector} [data-drop]`);
    for (const kind of ['dragover', 'drop']) target.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, { selector: WS, payload });
  await page.waitForTimeout(800);
  return state();
}
{
  await gotoApp();
  const two = await dropFiles([
    { name: 'a.pdf', filePath: path.join(CORPUS, 'simple-3p.pdf'), type: 'application/pdf' },
    { name: 'b.pdf', filePath: path.join(CORPUS, 'one-page.pdf'), type: 'application/pdf' },
  ]);
  obs('edge:drop-two', 'result', { error: two.error, rows: two.rows.length });
  if (!/one PDF/i.test(two.error)) fail('edge:drop-two', 'Dropping two PDFs does not explain the single-file rule', /one PDF/, two.error || '(no error)');

  const bad = await dropFiles([{ name: 'notes.txt', filePath: path.join(CORPUS, 'unicode.txt'), type: 'text/plain' }]);
  obs('edge:drop-non-pdf', 'result', { error: bad.error, rows: bad.rows.length });
  if (!bad.error) fail('edge:drop-non-pdf', 'Dropping a text file shows no error', 'a clear error', '(none)');
}

// ---------- Choose PDF button opens the picker; hero Clear selection empties the tool
{
  await gotoApp();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.locator(`${WS} [data-choose]`).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path.join(CORPUS, 'simple-3p.pdf'));
  await settle();
  let current = await state();
  if (current.rows.length !== 3) fail('edge:choose-button', 'Choose PDF button does not open a file', '3 rows', String(current.rows.length));
  obs('edge:choose-button', 'hero-clear', { hiddenAttribute: current.heroClearHidden, visible: await page.locator(`${WS} [data-clear]`).isVisible() });
  const againPromise = page.waitForEvent('filechooser');
  await page.locator(`${WS} [data-pdf-reupload]`).click();
  const again = await againPromise;
  await again.setFiles(path.join(CORPUS, 'one-page.pdf'));
  await settle();
  current = await state();
  if (current.rows.length !== 1) fail('edge:choose-button', 'Upload again does not replace the document', '1 row', String(current.rows.length));
}

// ---------- 4x on one page is a no-op in the output (mixed with a real turn)
{
  await gotoApp();
  await open(path.join(CORPUS, 'simple-3p.pdf'));
  await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(0).check();
  await turn('90', 4);
  await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(0).uncheck();
  await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1).check();
  await turn('90');
  const saved = await save();
  obs('edge:4x-mixed', 'result', saved.error ? { error: saved.error } : saved.rotations);
  if (saved.error) fail('edge:4x-mixed', 'Save fails', 'download', saved.error);
  else if (!equal(saved.rotations, [0, 90, 0])) fail('edge:4x-mixed', '4x turn leaves a change in the output', '[0,90,0]', JSON.stringify(saved.rotations));
}

// ---------- 4x on a stored-rotated page keeps the stored angle; size unchanged
{
  await gotoApp();
  await open(path.join(CORPUS, 'rotated.pdf'));
  await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1).check();
  await turn('90', 4);
  await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1).uncheck();
  await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(0).check();
  await turn('90');
  const saved = await save();
  const original = await readRotations(path.join(CORPUS, 'rotated.pdf'));
  obs('edge:4x-stored', 'result', saved.error ? { error: saved.error } : saved.rotations);
  if (saved.error) fail('edge:4x-stored', 'Save fails', 'download', saved.error);
  else {
    if (!equal(saved.rotations, [90, 90, 180, 270])) fail('edge:4x-stored', '4x on stored page changes output', '[90,90,180,270]', JSON.stringify(saved.rotations));
    if (!equal(saved.sizes, original.sizes)) fail('edge:4x-stored', 'Page size changed by rotation', JSON.stringify(original.sizes), JSON.stringify(saved.sizes));
  }
}

// ---------- Preview aspect inverts exactly 90 degrees per turn
{
  await gotoApp();
  await open(path.join(CORPUS, 'rotated.pdf'));
  await page.waitForTimeout(500);
  const before = (await state()).aspects.map((value) => {
    const [w, h] = value.split('/').map((part) => Number(part.trim()));
    return w / h;
  });
  await page.locator(`${WS} [data-select-all]`).click();
  await turn('90');
  await page.waitForTimeout(700);
  const after = (await state()).aspects.map((value) => {
    const [w, h] = value.split('/').map((part) => Number(part.trim()));
    return w / h;
  });
  obs('edge:preview-aspect', 'ratios', { before, after });
  for (let index = 0; index < before.length; index += 1) {
    const inverted = 1 / before[index];
    if (Math.abs(after[index] - inverted) > 0.02) fail('edge:preview-aspect', `Preview aspect for page ${index + 1} does not swap after 90°`, String(inverted), String(after[index]));
  }
}

// ---------- Keyboard-only: Space on checkbox, Enter on rotate and save
{
  await gotoApp();
  await open(path.join(CORPUS, 'simple-3p.pdf'));
  const box = page.locator(`${WS} [data-list] input[type=checkbox]`).first();
  await box.focus();
  await page.keyboard.press('Space');
  const checked = await box.isChecked();
  if (!checked) fail('edge:keyboard', 'Space does not check a page', 'checked', 'unchecked');
  await page.locator(`${WS} [data-rotate="90"]`).focus();
  await page.keyboard.press('Enter');
  const turned = await state();
  if (!turned.rows[0].text.includes('+90°')) fail('edge:keyboard', 'Enter on Rotate right does not turn the page', '+90°', turned.rows[0].text);
  await page.locator(`${WS} [data-run]`).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    const results = ws.querySelector('[data-results]');
    const error = ws.querySelector('[data-error]');
    return (!results.hidden && ws.querySelectorAll('[data-downloads] a').length > 0) || (error && error.textContent.trim());
  }, WS, { timeout: 120000 });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.locator(`${WS} [data-downloads] a`).first().click(),
  ]);
  const saved = await readRotations(await download.path());
  if (!equal(saved.rotations, [90, 0, 0])) fail('edge:keyboard', 'Keyboard run output wrong', '[90,0,0]', JSON.stringify(saved.rotations));
  else obs('edge:keyboard', 'ok', saved.rotations);
}

// ---------- Save twice: pending turns accumulate into the second output
{
  await gotoApp();
  await open(path.join(CORPUS, 'simple-3p.pdf'));
  await page.locator(`${WS} [data-select-all]`).click();
  await turn('90');
  const first = await save();
  await turn('90');
  const second = await save();
  obs('edge:save-twice', 'results', { first: first.error ?? first.rotations, second: second.error ?? second.rotations });
  if (first.error || second.error) fail('edge:save-twice', 'Second save fails', 'two downloads', JSON.stringify({ first: first.error, second: second.error }));
  else if (!equal(second.rotations, [180, 180, 180])) fail('edge:save-twice', 'Second save output wrong', '[180,180,180]', JSON.stringify(second.rotations));
}

await context.close();
await browser.close();

const report = { when: new Date().toISOString(), failures, observations, eventLog };
fs.writeFileSync(path.join(OUT, 'log2.json'), JSON.stringify(report, null, 2));
console.log(`\n=== pass 2: ${failures.length} failure(s), ${observations.length} observation(s), ${eventLog.length} event(s) ===`);
for (const item of failures) console.log(`\nFAIL [${item.fixture}] ${item.title}\n  expected: ${item.expected}\n  actual:   ${item.actual}`);
console.log('\n-- events --');
for (const item of eventLog) console.log(`${item.kind}: ${item.text}${item.url ? ` (${item.url})` : ''}`);
console.log('\n-- observations --');
for (const item of observations) console.log(`[${item.scope}] ${item.key}: ${JSON.stringify(item.value)}`);
process.exitCode = failures.length ? 1 : 0;
