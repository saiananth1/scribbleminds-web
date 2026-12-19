// Throwaway audit for rotate-pdf-pages. Writes only under .scratch/pdf-audit/rotate-pdf-pages/.
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.resolve('.scratch/pdf-edge-corpus/files');
const OUT = path.resolve('.scratch/pdf-audit/rotate-pdf-pages');
const FIXTURES = path.join(OUT, 'fixtures');
fs.mkdirSync(FIXTURES, { recursive: true });

const WS = '[data-pdf-workspace="rotate"]';
const failures = [];
const observations = [];
const eventLog = [];

function obs(scope, key, value) {
  observations.push({ scope, key, value });
}
function fail(fixture, title, expected, actual, extra = {}) {
  failures.push({ fixture, title, expected, actual, ...extra });
}

async function snap(page, name) {
  const file = path.join(OUT, `bug-${name.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()}.png`);
  await page.screenshot({ path: file, fullPage: false }).catch(() => {});
  return file;
}

async function readRotations(filePath) {
  const bytes = fs.readFileSync(filePath);
  const doc = await PDFDocument.load(bytes);
  return {
    pageCount: doc.getPageCount(),
    rotations: doc.getPages().map((page) => page.getRotation().angle),
  };
}

function wire(page, scope) {
  page.on('console', (message) => {
    if (message.type() === 'error') eventLog.push({ scope, kind: 'console.error', text: message.text(), location: message.location() });
    else if (message.type() === 'warning') eventLog.push({ scope, kind: 'console.warning', text: message.text() });
  });
  page.on('pageerror', (error) => eventLog.push({ scope, kind: 'pageerror', text: String(error) }));
  page.on('requestfailed', (request) => eventLog.push({ scope, kind: 'requestfailed', url: request.url(), text: request.failure()?.errorText }));
}

async function newSession(browser, viewport, scope) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  wire(page, scope);
  return { context, page };
}

async function workspaceState(page) {
  return page.evaluate((selector) => {
    const ws = document.querySelector(selector);
    if (!ws) return { missing: true };
    const rows = [...ws.querySelectorAll('[data-list] > li')];
    return {
      missing: false,
      error: ws.querySelector('[data-error]')?.textContent.trim() ?? '',
      status: ws.querySelector('[data-status]')?.textContent.trim() ?? '',
      controlsHidden: ws.querySelector('[data-controls]')?.hidden ?? null,
      busy: ws.querySelector('[data-controls]')?.getAttribute('aria-busy'),
      rows: rows.map((row) => ({
        text: row.textContent.replace(/\s+/g, ' ').trim(),
        checked: row.querySelector('input[type=checkbox]')?.checked ?? null,
        thumb: row.querySelector('canvas') ? 'canvas' : row.querySelector('img') ? 'img' : (row.querySelector('.pdf-card-thumb')?.textContent ?? ''),
      })),
      rotate: [...ws.querySelectorAll('[data-rotate]')].map((button) => ({ angle: button.dataset.rotate, disabled: button.disabled })),
      runDisabled: ws.querySelector('[data-run]')?.disabled ?? null,
      runConverted: ws.querySelector('[data-run]')?.hasAttribute('data-converted') ?? null,
      resultsHidden: ws.querySelector('[data-results]')?.hidden ?? null,
      downloadCount: ws.querySelectorAll('[data-downloads] a').length,
      downloadHref: ws.querySelector('[data-downloads] a')?.getAttribute('href')?.slice(0, 12) ?? '',
      downloadName: ws.querySelector('[data-downloads] a')?.getAttribute('download') ?? '',
      previewHidden: ws.querySelector('[data-preview-drawer]')?.hidden ?? null,
      zoom: ws.querySelector('[data-zoom]')?.textContent ?? '',
      exportRowVisible: (() => {
        const row = ws.querySelector('[data-results] .editor-secondary-row');
        return row ? !row.hidden : false;
      })(),
      selectAllDisabled: ws.querySelector('[data-select-all]')?.disabled ?? null,
      selectNoneDisabled: ws.querySelector('[data-select-none]')?.disabled ?? null,
      statusRole: ws.querySelector('[data-status]')?.getAttribute('role') ?? '',
      errorRole: ws.querySelector('[data-error]')?.getAttribute('role') ?? '',
    };
  }, WS);
}

async function upload(page, file) {
  await page.locator(`${WS} [data-picker]`).setInputFiles(file);
}

async function waitSettled(page, timeout = 90000) {
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    if (!ws) return false;
    const controls = ws.querySelector('[data-controls]');
    const busy = controls?.getAttribute('aria-busy') === 'true';
    if (busy) return false;
    const list = ws.querySelector('[data-list]');
    const error = ws.querySelector('[data-error]');
    return (list && list.children.length > 0) || (error && error.textContent.trim().length > 0);
  }, WS, { timeout });
}

async function uploadAndSettle(page, file, timeout) {
  await upload(page, file);
  await waitSettled(page, timeout);
  return workspaceState(page);
}

async function clickRotate(page, angle, times = 1) {
  const button = page.locator(`${WS} [data-rotate="${angle}"]`);
  for (let index = 0; index < times; index += 1) await button.click();
}

async function clickUntilDisabled(locator, max = 40) {
  for (let index = 0; index < max; index += 1) {
    if (await locator.isDisabled()) return;
    await locator.click();
  }
}

async function saveAndDownload(page, timeout = 120000) {
  const run = page.locator(`${WS} [data-run]`);
  await run.click();
  await page.waitForFunction((selector) => {
    const ws = document.querySelector(selector);
    const results = ws.querySelector('[data-results]');
    const error = ws.querySelector('[data-error]');
    return (!results.hidden && ws.querySelectorAll('[data-downloads] a').length > 0) || (error && error.textContent.trim());
  }, WS, { timeout });
  const state = await workspaceState(page);
  if (state.error) return { error: state.error, state };
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.locator(`${WS} [data-downloads] a`).first().click(),
  ]);
  const downloadPath = await download.path();
  const result = await readRotations(downloadPath);
  return { download, path: downloadPath, filename: download.suggestedFilename(), ...result, state };
}

function rotationsEqual(actual, expected) {
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

const browser = await chromium.launch();

// ---------------------------------------------------------------- fixtures
const corpus = fs.readdirSync(CORPUS).filter((name) => name.endsWith('.pdf')).sort();
const acceptedNames = ['acroform', 'attachment', 'blank-mixed', 'images', 'mixed-sizes', 'one-page', 'rotated', 'scanned', 'simple-3p', 'sixty-pages', 'tables', 'twelve-pages'];
const rejectedNames = ['corrupt', 'not-a-pdf', 'protected', 'zero-byte'];
const storedRotations = {};
for (const name of corpus) {
  try {
    storedRotations[name] = await readRotations(path.join(CORPUS, name));
  } catch {
    storedRotations[name] = undefined;
  }
}

// Extra generated invalid fixtures (page-limit and size-limit) live in the audit dir.
const overPages = await PDFDocument.create();
for (let index = 0; index < 101; index += 1) overPages.addPage([200, 200]);
fs.writeFileSync(path.join(FIXTURES, '101-pages.pdf'), await overPages.save());
const baseBytes = fs.readFileSync(path.join(CORPUS, 'simple-3p.pdf'));
const oversize = Buffer.concat([baseBytes, Buffer.alloc(21 * 1024 * 1024)]);
fs.writeFileSync(path.join(FIXTURES, 'oversize.pdf'), oversize);

// -------------------------------------------------------- desktop main run
{
  const { context, page } = await newSession(browser, { width: 1440, height: 1000 }, 'desktop-public');
  await page.goto(`${BASE}/pdf-tools/rotate-pdf-pages/`, { waitUntil: 'domcontentloaded' });

  for (const name of corpus) {
    console.log(`[fixture] ${name}`);
    const file = path.join(CORPUS, name);
    const scope = `public:${name}`;
    const stem = name.replace(/\.pdf$/, '');
    const state = await uploadAndSettle(page, file);
    const accepted = state.rows.length > 0 && !state.error;
    const shouldAccept = acceptedNames.includes(stem);
    if (shouldAccept && !accepted) {
      fail(scope, `Rejects a supported PDF (${name})`, 'pages listed', state.error || `rows=${state.rows.length}`);
      await snap(page, `${scope}-rejected`);
      continue;
    }
    if (!shouldAccept && accepted) {
      // corrupt.pdf may be recoverable by PDF.js; record instead of assuming.
      obs(scope, 'accepted-by-accident', state.rows.length);
    }
    if (!accepted) {
      obs(scope, 'error', state.error);
      if (!state.error) fail(scope, 'Invalid input shows no error', 'role=alert message', JSON.stringify(state));
      if (state.rows.length) fail(scope, 'Invalid input leaves stale page rows', 'no rows', `${state.rows.length} rows`);
      continue;
    }

    // Controls: no page starts checked, rotate disabled, preview state.
    const initial = state;
    if (initial.rows.some((row) => row.checked)) fail(scope, 'A page starts checked', 'all unchecked', JSON.stringify(initial.rows.map((r) => r.checked)));
    if (initial.rotate.some((button) => !button.disabled)) fail(scope, 'Rotate enabled with no selection', 'both disabled', JSON.stringify(initial.rotate));
    obs(scope, 'initial', { status: initial.status, rows: initial.rows.length, previewHidden: initial.previewHidden, thumbs: initial.rows.map((r) => r.thumb) });
    if (initial.rows.some((row) => row.thumb !== 'canvas' && row.thumb !== 'img' && !/\.(pdf|png|jpg)/i.test(row.thumb) && row.thumb === '')) {
      fail(scope, 'Page row has no thumbnail/fallback', 'canvas or page badge', JSON.stringify(initial.rows.map((r) => r.thumb)));
    }

    // Select all -> rotate right once -> rotate left once (back to 0).
    await page.locator(`${WS} [data-select-all]`).click();
    let selected = await workspaceState(page);
    if (selected.rows.some((row) => !row.checked)) fail(scope, 'Select all does not check every page', 'all checked', JSON.stringify(selected.rows.map((r) => r.checked)));
    if (selected.rotate.some((button) => button.disabled)) fail(scope, 'Rotate stays disabled after Select all', 'both enabled', JSON.stringify(selected.rotate));

    await clickRotate(page, '90');
    let turned = await workspaceState(page);
    if (!turned.rows.every((row) => row.text.includes('+90°'))) fail(scope, 'Rotate right badge is not +90° on every page', '+90° on all rows', JSON.stringify(turned.rows.map((r) => r.text)));
    if (!turned.status.includes('Rotation updated')) fail(scope, 'Rotate click does not announce pending save', 'Rotation updated…', turned.status);

    await clickRotate(page, '-90');
    turned = await workspaceState(page);
    if (turned.rows.some((row) => /\+\d+°/.test(row.text))) fail(scope, 'Rotate left after right does not return to 0°', 'no angle badge', JSON.stringify(turned.rows.map((r) => r.text)));

    // Four right turns return to 0°, then save with one more turn.
    await clickRotate(page, '90', 4);
    turned = await workspaceState(page);
    if (turned.rows.some((row) => /\+\d+°/.test(row.text))) fail(scope, '4x rotate right does not return to original', 'no badge', JSON.stringify(turned.rows.map((r) => r.text)));
    await clickRotate(page, '90');

    const saved = await saveAndDownload(page);
    const original = storedRotations[name]?.rotations ?? [];
    const expected = original.map((angle) => (angle + 90) % 360);
    if (saved.error) {
      fail(scope, 'Save fails for a rotated document', 'download', saved.error);
    } else {
      if (saved.filename !== `${stem}-rotated.pdf`) fail(scope, 'Wrong download filename', `${stem}-rotated.pdf`, saved.filename);
      if (saved.pageCount !== original.length) fail(scope, 'Downloaded page count changed', String(original.length), String(saved.pageCount));
      if (!rotationsEqual(saved.rotations, expected)) fail(scope, 'Downloaded /Rotate angles are wrong after Rotate right on all pages', JSON.stringify(expected), JSON.stringify(saved.rotations), { stored: original });
      obs(scope, 'right-all', { expected, actual: saved.rotations });
    }

    // Re-upload the same fixture, then 4x + save must not add anything.
    await uploadAndSettle(page, file);
    await page.locator(`${WS} [data-select-all]`).click();
    await clickRotate(page, '90', 4);
    const afterFour = await workspaceState(page);
    if (afterFour.rows.some((row) => /\+\d+°/.test(row.text))) fail(scope, '4x badge check (fresh upload)', 'no badge', JSON.stringify(afterFour.rows.map((r) => r.text)));
    const saveNoop = await saveAndDownload(page);
    obs(scope, 'save-after-4x', saveNoop.error ? { error: saveNoop.error } : { rotations: saveNoop.rotations });
    if (!saveNoop.error) {
      if (!rotationsEqual(saveNoop.rotations, original)) fail(scope, 'Save after 4x changes /Rotate', JSON.stringify(original), JSON.stringify(saveNoop.rotations));
    }
  }

  // Subset selection on simple-3p: left on page 1, right on page 2, page 3 untouched.
  {
    console.log('[phase] subset');
    const scope = 'public:subset-simple-3p';
    await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
    await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(0).check();
    await clickRotate(page, '-90');
    await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1).check();
    await clickRotate(page, '90');
    const subsetState = await workspaceState(page);
    const saved = await saveAndDownload(page);
    if (saved.error) fail(scope, 'Subset save fails', 'download', saved.error);
    else if (!rotationsEqual(saved.rotations, [270, 90, 0])) fail(scope, 'Subset rotation wrong', '[270,90,0]', JSON.stringify(saved.rotations));
    else obs(scope, 'ok', saved.rotations);
    obs(scope, 'rows', subsetState.rows.map((r) => r.text));
  }

  // Uncheck a page after turning it: does Save still rotate it?
  {
    const scope = 'public:uncheck-after-rotate';
    await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
    const box = page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1);
    await box.check();
    await clickRotate(page, '90');
    await box.uncheck();
    const pending = await workspaceState(page);
    const saved = await saveAndDownload(page);
    obs(scope, 'pending', { checked: pending.rows.map((r) => r.checked), rows: pending.rows.map((r) => r.text), status: pending.status });
    if (saved.error) obs(scope, 'save-error', saved.error);
    else {
      obs(scope, 'saved', saved.rotations);
      if (saved.rotations[1] !== 0) {
        fail(scope, 'Unchecked page is still rotated on save', 'page 2 stays 0 (unchecked)', JSON.stringify(saved.rotations), { rows: pending.rows.map((r) => r.text), status: pending.status });
        await snap(page, scope);
      }
    }
  }

  // Clear page selection after turning: pending turns survive?
  {
    const scope = 'public:clear-selection-after-rotate';
    await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
    await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1).check();
    await clickRotate(page, '90');
    await page.locator(`${WS} [data-select-none]`).click();
    await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(2).check();
    await clickRotate(page, '90');
    const pending = await workspaceState(page);
    const saved = await saveAndDownload(page);
    obs(scope, 'pending', { checked: pending.rows.map((r) => r.checked), rows: pending.rows.map((r) => r.text), status: pending.status });
    if (saved.error) obs(scope, 'save-error', saved.error);
    else {
      obs(scope, 'saved', saved.rotations);
      if (saved.rotations[1] !== 0) {
        fail(scope, 'Page rotated before Clear page selection is still rotated on save', 'page 2 stays 0 after clearing selection', JSON.stringify(saved.rotations));
        await snap(page, scope);
      }
    }
  }

  // rotated.pdf: stored 90/180/270 handling (90+90=180 etc.) and left turns.
  {
    console.log('[phase] stored rotations');
    const file = path.join(CORPUS, 'rotated.pdf');
    const scope = 'public:rotated-stored';
    await uploadAndSettle(page, file);
    await page.locator(`${WS} [data-select-all]`).click();
    await clickRotate(page, '90', 2); // add 180
    let saved = await saveAndDownload(page);
    if (saved.error) fail(scope, 'Save fails (add 180)', 'download', saved.error);
    else if (!rotationsEqual(saved.rotations, [180, 270, 0, 90])) fail(scope, 'Stored rotation + 180 wrong', '[180,270,0,90]', JSON.stringify(saved.rotations));
    else obs(scope, 'right-180', saved.rotations);

    await uploadAndSettle(page, file);
    await page.locator(`${WS} [data-select-all]`).click();
    await clickRotate(page, '-90');
    saved = await saveAndDownload(page);
    if (saved.error) fail(scope, 'Save fails (left 90)', 'download', saved.error);
    else if (!rotationsEqual(saved.rotations, [270, 0, 90, 180])) fail(scope, 'Stored rotation - 90 wrong', '[270,0,90,180]', JSON.stringify(saved.rotations));
    else obs(scope, 'left-90', saved.rotations);

    // Subset on stored rotated pages: page 2 +90, page 3 -90.
    await uploadAndSettle(page, file);
    await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(1).check();
    await clickRotate(page, '90');
    await page.locator(`${WS} [data-list] input[type=checkbox]`).nth(2).check();
    await clickRotate(page, '-90');
    saved = await saveAndDownload(page);
    if (saved.error) fail(scope, 'Save fails (subset on stored)', 'download', saved.error);
    else if (!rotationsEqual(saved.rotations, [0, 180, 90, 270])) fail(scope, 'Subset on stored rotations wrong', '[0,180,90,270]', JSON.stringify(saved.rotations));
    else obs(scope, 'subset', saved.rotations);
  }

  // Invalid inputs and recovery.
  {
    console.log('[phase] invalid inputs');
    const scope = 'public:invalid';
    const invalid = [
      ['zero-byte.pdf', 'zero-byte PDF'],
      ['not-a-pdf.pdf', 'non-PDF bytes'],
      ['corrupt.pdf', 'corrupt PDF'],
      ['protected.pdf', 'password-protected PDF'],
      ['complex.md', 'non-PDF file type'],
    ];
    for (const [name, label] of invalid) {
      const state = await uploadAndSettle(page, path.join(CORPUS, name));
      obs(scope, label, { error: state.error, rows: state.rows.length, status: state.status });
      if (!state.error && state.rows.length === 0) fail(scope, `${label} shows no message`, 'role=alert error', JSON.stringify(state));
      // The app must stay usable after the failure.
      const recovered = await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
      if (recovered.error || recovered.rows.length !== 3) fail(scope, `Cannot recover after ${label}`, 'simple-3p opens', JSON.stringify({ error: recovered.error, rows: recovered.rows.length }));
    }
    for (const [file, label, expected] of [
      [path.join(FIXTURES, '101-pages.pdf'), 'over 100 pages', /no more than 100 pages/],
      [path.join(FIXTURES, 'oversize.pdf'), 'over 20 MB', /no larger than 20 MB/],
    ]) {
      const state = await uploadAndSettle(page, file);
      obs(scope, label, { error: state.error, rows: state.rows.length });
      if (!expected.test(state.error)) fail(scope, `${label} error missing`, String(expected), state.error || '(no error)');
    }
  }

  // Re-upload with a second valid file and with an invalid one mid-session.
  {
    const scope = 'public:reupload';
    await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
    await page.locator(`${WS} [data-select-all]`).click();
    await clickRotate(page, '90');
    await uploadAndSettle(page, path.join(CORPUS, 'twelve-pages.pdf'));
    const switched = await workspaceState(page);
    if (switched.rows.length !== 12) fail(scope, 'Re-upload does not replace the document', '12 rows', String(switched.rows.length));
    if (switched.rows.some((row) => /\+\d+°/.test(row.text))) fail(scope, 'Re-upload keeps pending rotation badges', 'no badges', JSON.stringify(switched.rows.map((r) => r.text)));
    await upload(page, path.join(CORPUS, 'not-a-pdf.pdf'));
    await waitSettled(page);
    const failedSwitch = await workspaceState(page);
    obs(scope, 'after-invalid-reupload', { rows: failedSwitch.rows.length, error: failedSwitch.error });
    if (failedSwitch.rows.length) fail(scope, 'Failed re-upload keeps the previous document', 'previous document preserved (spec)', `rows=${failedSwitch.rows.length} error=${failedSwitch.error}`);
  }

  // Drag and drop.
  {
    const scope = 'public:drag-drop';
    await page.goto(`${BASE}/pdf-tools/rotate-pdf-pages/`, { waitUntil: 'domcontentloaded' });
    const bytes = fs.readFileSync(path.join(CORPUS, 'simple-3p.pdf')).toString('base64');
    await page.evaluate(({ selector, data }) => {
      const binary = atob(data);
      const array = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) array[index] = binary.charCodeAt(index);
      const file = new File([array], 'dropped.pdf', { type: 'application/pdf' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const drop = document.querySelector(`${selector} [data-drop]`);
      for (const type of ['dragover', 'drop']) drop.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, { selector: WS, data: bytes });
    await waitSettled(page);
    const dropped = await workspaceState(page);
    if (dropped.rows.length !== 3 || dropped.error) fail(scope, 'Drag and drop does not open a PDF', '3 rows', JSON.stringify({ rows: dropped.rows.length, error: dropped.error }));
    else obs(scope, 'ok', dropped.rows.length);
  }

  // Preview drawer controls on the public route (auto-opens for <=10 pages).
  {
    const scope = 'public:preview-controls';
    await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
    let state = await workspaceState(page);
    if (state.previewHidden !== false) fail(scope, 'Preview does not open for a small document', 'visible', String(state.previewHidden));
    await page.locator(`${WS} [data-zoom-in]`).click();
    await page.locator(`${WS} [data-zoom-in]`).click();
    let zoom = (await workspaceState(page)).zoom;
    if (zoom !== '150%') fail(scope, 'Zoom in does not step 25%', '150%', zoom);
    await page.locator(`${WS} [data-zoom-out]`).click();
    zoom = (await workspaceState(page)).zoom;
    if (zoom !== '125%') fail(scope, 'Zoom out does not step 25%', '125%', zoom);
    await page.locator(`${WS} [data-zoom-fit]`).click();
    const fitZoom = (await workspaceState(page)).zoom;
    obs(scope, 'fit-zoom', fitZoom);
    await clickUntilDisabled(page.locator(`${WS} [data-zoom-out]`));
    zoom = (await workspaceState(page)).zoom;
    if (zoom !== '50%') fail(scope, 'Zoom out does not stop at 50%', '50%', zoom);
    await clickUntilDisabled(page.locator(`${WS} [data-zoom-in]`));
    zoom = (await workspaceState(page)).zoom;
    if (zoom !== '500%') fail(scope, 'Zoom in does not stop at 500%', '500%', zoom);
    await page.locator(`${WS} [data-close-preview]`).click();
    state = await workspaceState(page);
    if (state.previewHidden !== true) fail(scope, 'Close preview does not hide the drawer', 'hidden', String(state.previewHidden));
    await page.locator(`${WS} [data-list] [data-preview-page]`).first().click();
    state = await workspaceState(page);
    if (state.previewHidden !== false) fail(scope, 'Preview button does not reopen the drawer', 'visible', String(state.previewHidden));
  }

  await context.close();
}

// -------------------------------------------------------- app route desktop
{
  const { context, page } = await newSession(browser, { width: 1440, height: 1000 }, 'desktop-app');
  await page.goto(`${BASE}/app/rotate-pdf-pages/`, { waitUntil: 'domcontentloaded' });

  const scope = 'app:main';
  const state = await uploadAndSettle(page, path.join(CORPUS, 'twelve-pages.pdf'));
  if (state.rows.length !== 12) fail(scope, 'App route does not list 12 pages', '12 rows', String(state.rows.length));
  if (state.previewHidden !== true) fail(scope, 'App preview should stay closed until Preview is clicked', 'hidden', String(state.previewHidden));

  await page.locator(`${WS} [data-list] [data-preview-page]`).first().click();
  let after = await workspaceState(page);
  if (after.previewHidden !== false) fail(scope, 'Preview button does not open the drawer', 'visible', String(after.previewHidden));
  await page.locator(`${WS} [data-close-preview]`).click();

  await page.locator(`${WS} [data-list] input[type=checkbox]`).first().check();
  await clickRotate(page, '90');
  await clickRotate(page, '-90');
  after = await workspaceState(page);
  if (after.rows.some((row) => /\+\d+°/.test(row.text))) fail(scope, 'App rotate left/right does not cancel', 'no badge', JSON.stringify(after.rows.map((r) => r.text)));

  await page.locator(`${WS} [data-select-all]`).click();
  await clickRotate(page, '90');
  const saved = await saveAndDownload(page);
  if (saved.error) fail(scope, 'App save fails', 'download', saved.error);
  else if (!rotationsEqual(saved.rotations, Array(12).fill(90))) fail(scope, 'App output rotations wrong', JSON.stringify(Array(12).fill(90)), JSON.stringify(saved.rotations));
  else obs(scope, 'saved', saved.rotations);

  // Post-export controls: Export As menu, Print, Delete.
  after = await workspaceState(page);
  if (!after.exportRowVisible) fail(scope, 'Export As / Print / Delete row missing after save', 'visible', String(after.exportRowVisible));
  await page.locator(`${WS} [data-results] .compress-export > button`).click();
  const menuVisible = await page.locator(`${WS} [data-results] [data-compress-export-menu]`).isVisible();
  if (!menuVisible) fail(scope, 'Export As menu does not open', 'visible', 'hidden');
  const [exported] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.locator(`${WS} [data-results] [data-compress-export-menu] [role=menuitem]`).first().click(),
  ]);
  const exportedPath = await exported.path();
  const head = fs.readFileSync(exportedPath).subarray(0, 3);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  obs(scope, 'export-as', { filename: exported.suggestedFilename(), isJpeg });
  if (!isJpeg) fail(scope, 'Export As Image (.jpg) does not produce a JPEG', 'JPEG bytes', JSON.stringify([...head]));

  await page.locator(`${WS} [data-results] [data-compress-icons] button[aria-label^="Print"]`).click();
  await page.waitForTimeout(1500);
  const printState = await workspaceState(page);
  obs(scope, 'print', { status: printState.status, error: printState.error });

  await page.locator(`${WS} [data-results] [data-compress-icons] button[aria-label^="Delete"]`).click();
  after = await workspaceState(page);
  if (after.rows.length !== 0 || !after.controlsHidden) fail(scope, 'Delete result does not reset the tool', 'empty state', JSON.stringify({ rows: after.rows.length, controlsHidden: after.controlsHidden }));
  else obs(scope, 'delete-result', { status: after.status });

  // Upload again through the toolbar control.
  await uploadAndSettle(page, path.join(CORPUS, 'one-page.pdf'));
  const chooserPromise = page.waitForEvent('filechooser');
  await page.locator(`${WS} [data-pdf-reupload]`).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path.join(CORPUS, 'simple-3p.pdf'));
  await waitSettled(page);
  after = await workspaceState(page);
  if (after.rows.length !== 3) fail(scope, 'Upload again does not replace the file', '3 rows', String(after.rows.length));

  // Header reset control.
  await page.locator('[data-app-reset]').click();
  after = await workspaceState(page);
  if (after.rows.length !== 0 || !after.controlsHidden) fail(scope, 'Reset tool does not clear the workspace', 'empty state', JSON.stringify({ rows: after.rows.length, controlsHidden: after.controlsHidden }));

  await context.close();
}

// -------------------------------------------------------- mobile layout
for (const [label, route] of [['mobile-public', '/pdf-tools/rotate-pdf-pages/'], ['mobile-app', '/app/rotate-pdf-pages/']]) {
  const { context, page } = await newSession(browser, { width: 390, height: 844 }, label);
  await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
  const state = await uploadAndSettle(page, path.join(CORPUS, 'simple-3p.pdf'));
  await page.locator(`${WS} [data-select-all]`).click();
  await clickRotate(page, '90');
  const saved = await saveAndDownload(page);
  if (saved.error) fail(label, 'Mobile save fails', 'download', saved.error);
  const layout = await page.evaluate(() => {
    const doc = document.documentElement;
    const offenders = [];
    for (const element of document.querySelectorAll('body *')) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > window.innerWidth + 1 || rect.left < -1) {
        offenders.push({ tag: element.tagName, cls: String(element.className).slice(0, 80), right: Math.round(rect.right), left: Math.round(rect.left), width: Math.round(rect.width) });
      }
    }
    return { scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth, offenders: offenders.slice(0, 25) };
  });
  obs(label, 'layout', layout);
  if (layout.scrollWidth > layout.innerWidth + 1) {
    fail(label, 'Horizontal overflow at 390x844', 'scrollWidth <= innerWidth', `scrollWidth=${layout.scrollWidth} innerWidth=${layout.innerWidth}`, { offenders: layout.offenders });
    await snap(page, `${label}-overflow`);
  }
  // Controls still reachable at mobile width.
  if (state.rows.length !== 3) fail(label, 'Mobile upload does not list pages', '3 rows', String(state.rows.length));
  await context.close();
}

// -------------------------------------------------------- desktop layout
{
  const { context, page } = await newSession(browser, { width: 1440, height: 1000 }, 'desktop-layout');
  await page.goto(`${BASE}/pdf-tools/rotate-pdf-pages/`, { waitUntil: 'domcontentloaded' });
  await uploadAndSettle(page, path.join(CORPUS, 'mixed-sizes.pdf'));
  await page.locator(`${WS} [data-select-all]`).click();
  await clickRotate(page, '90');
  await saveAndDownload(page);
  const layout = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  obs('desktop-layout', 'layout', layout);
  if (layout.scrollWidth > layout.innerWidth + 1) {
    fail('desktop-layout', 'Horizontal overflow at 1440x1000', 'scrollWidth <= innerWidth', JSON.stringify(layout));
    await snap(page, 'desktop-overflow');
  }
  await context.close();
}

await browser.close();

// ---------------------------------------------------------------- report
const report = { base: BASE, when: new Date().toISOString(), failures, observations, eventLog };
fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(report, null, 2));

console.log(`\n=== rotate-pdf-pages audit: ${failures.length} failure(s), ${observations.length} observation(s), ${eventLog.length} console/network event(s) ===`);
for (const item of failures) {
  console.log(`\nFAIL [${item.fixture}] ${item.title}\n  expected: ${item.expected}\n  actual:   ${item.actual}`);
}
console.log('\n-- console/network events --');
for (const item of eventLog) console.log(`[${item.scope}] ${item.kind}: ${item.text}${item.url ? ` (${item.url})` : ''}`);
console.log('\n-- selected observations --');
for (const item of observations) {
  if (/error|save-after-4x|saved|layout|invalid|after-invalid|uncheck|clear-selection|right-|left-|subset|print|export/.test(item.key)) {
    console.log(`[${item.scope}] ${item.key}: ${JSON.stringify(item.value)}`);
  }
}
process.exitCode = failures.length ? 1 : 0;
