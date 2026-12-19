// Functional audit of PDF Interleave (/app/pdf-interleave/ + landing route).
// Run from the repo root: node .scratch/pdf-audit/pdf-interleave/audit.mjs
import { chromium } from 'playwright';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  HERE, BASE, DESKTOP, MOBILE, fx, openApp, gotoApp, chooseFiles, runTool, downloadResult,
  errorState, fingerprints, fingerprintsOfFile, interleave, firstDiff, canvasInkStats, watch,
} from './lib.mjs';

const SHOTS = path.join(HERE, 'shots');
const DOWNLOADS = path.join(HERE, 'downloads');
const checks = [];
function t(caseName, name, cond, detail = '') {
  checks.push({ case: caseName, name, pass: Boolean(cond), detail: String(detail) });
  console.log(`${cond ? 'ok  ' : 'FAIL'} [${caseName}] ${name}${cond || !detail ? '' : ` :: ${detail}`}`);
}
const slug = (s) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${slug(name)}.png`), fullPage: true });
}

// ── Pair cases: order, sizes, meta, filename, download integrity ────────────
async function pairCase(browser, c, files, { startWith = 'first', route = '/app/pdf-interleave/', viewport = DESKTOP } = {}) {
  const { page, context, errors } = await openApp(browser, viewport, route);
  try {
    await chooseFiles(page, files);
    if (startWith !== 'first') await page.selectOption('#wb-pdf-interleave-startWith', startWith);
    await runTool(page);
    const err = await errorState(page);
    t(c, 'run succeeds', !err.visible, err.text);
    if (err.visible) { await shot(page, `${c}-error`); return; }
    const meta = norm(await page.locator('[data-wb-meta]').textContent());
    const [a, b] = await Promise.all([fingerprintsOfFile(files[0]), fingerprintsOfFile(files[1])]);
    const expected = interleave(a, b, startWith);
    t(c, `meta says ${a.length} + ${b.length} into ${expected.length}`, meta === `Interleaved ${a.length} + ${b.length} pages into ${expected.length} pages.`, meta);
    const result = await downloadResult(page);
    const wantName = `${files[0].replace(/\.pdf$/i, '')}-interleaved.pdf`;
    t(c, `download is named ${wantName}`, result.name === wantName, result.name);
    t(c, 'download is a nonempty PDF', result.bytes.length > 100 && result.bytes.subarray(0, 5).toString() === '%PDF-', `${result.bytes.length} bytes`);
    await writeFile(path.join(DOWNLOADS, `${slug(c)}.pdf`), result.bytes);
    let actual;
    try { actual = await fingerprints(result.bytes); } catch (e) { t(c, 'output re-opens as PDF', false, e.message); return; }
    t(c, `output has ${expected.length} pages`, actual.length === expected.length, String(actual.length));
    const diff = firstDiff(actual, expected);
    t(c, 'interleaved order, sizes, rotations and page content match', !diff, diff);
    t(c, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    await shot(page, `${c}-result`);
  } finally { await context.close(); }
}

// ── Error / invalid-input cases ─────────────────────────────────────────────
async function errorCase(browser, c, files, expectError) {
  const { page, context, errors } = await openApp(browser, DESKTOP);
  try {
    await chooseFiles(page, files);
    await runTool(page);
    const state = await errorState(page);
    if (expectError) {
      t(c, 'error message shown', state.visible, state.text);
      t(c, 'status reads Check input', state.status === 'Check input', state.status);
      t(c, 'no download offered', !state.hasDownload);
    } else {
      t(c, 'NO download for invalid input (expected error instead)', !state.hasDownload, state.hasDownload ? `downloaded after accepting ${files.length} file(s)` : '');
      if (state.hasDownload) {
        const meta = norm(await page.locator('[data-wb-meta]').textContent());
        t(c, 'if accepted, every chosen file is accounted for', false, `meta: ${meta}`);
      }
    }
    t(c, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    await shot(page, `${c}-state`);
  } finally { await context.close(); }
}

// ── Encrypted input: must not silently produce a blank page ────────────────
async function protectedCase(browser, c, files, { protectedName = 'protected.pdf', password } = {}) {
  const { page, context, errors } = await openApp(browser, DESKTOP);
  try {
    await chooseFiles(page, files);
    await runTool(page);
    const state = await errorState(page);
    t(c, 'password-protected PDF is refused with an error', state.visible, state.hasDownload ? 'no error: a download was produced' : state.status);
    if (!state.hasDownload) {
      t(c, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
      return;
    }
    const result = await downloadResult(page);
    await writeFile(path.join(DOWNLOADS, `${slug(c)}-output.pdf`), result.bytes);
    await shot(page, `${c}-result`);
    const out = await fingerprints(result.bytes);
    const src = await fingerprintsOfFile(protectedName, password);
    const readableSrc = src.filter((p) => p.text && p.text !== '?unreadable?');
    t(c, `source fixture has ${src.length} page(s), ${readableSrc.length} readable with text`, readableSrc.length > 0 || password === undefined, src.map((p) => JSON.stringify(p.text)).join(','));
    const matched = src.map((s) => ({ src: s, idx: out.findIndex((p) => p.hash === s.hash) }));
    t(c, 'every protected page is carried into the output', matched.every((m) => m.idx !== -1), matched.map((m) => m.idx).join(','));
    for (const m of matched.filter((x) => x.idx !== -1 && x.src.text && x.src.text !== '?unreadable?')) {
      const readable = out[m.idx].text !== '' && out[m.idx].text !== '?unreadable?';
      t(c, `protected page ${m.idx + 1} keeps its content`, readable, `source text=${JSON.stringify(m.src.text)} output text=${JSON.stringify(out[m.idx].text)}`);
    }
    t(c, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    // Re-open the output in the app preview on a separate page and measure ink per page.
    const previewPage = await context.newPage();
    const previewErrors = [];
    watch(previewPage, previewErrors);
    await gotoApp(previewPage);
    await previewPage.locator('#wb-pdf-interleave-file').setInputFiles([path.join(DOWNLOADS, `${slug(c)}-output.pdf`)]);
    await previewPage.waitForFunction((n) => document.querySelectorAll('.preview-paper canvas').length >= n, out.length, { timeout: 90000 });
    await previewPage.waitForTimeout(800);
    const ink = await canvasInkStats(previewPage);
    if (readableSrc.length) {
      t(c, 'every output page renders visible content', ink.every((p) => p.ink > 0), ink.map((p, i) => `p${i + 1}:${p.ink}px`).join(' '));
    } else {
      console.log(`info [${c}] ink per page: ${ink.map((p, i) => `p${i + 1}:${p.ink}px`).join(' ')}`);
    }
    await previewPage.locator('.converter-preview').screenshot({ path: path.join(SHOTS, `${slug(c)}-preview.png`) }).catch(async () => shot(previewPage, `${c}-preview`));
    t(c, 'preview page has no console/page/network errors', previewErrors.length === 0, previewErrors.join(' ;; '));
  } finally { await context.close(); }
}

// ── Controls on the app route ──────────────────────────────────────────────
async function controlsCase(browser) {
  const C = 'controls';
  const { page, context, errors } = await openApp(browser, DESKTOP);
  try {
    await chooseFiles(page, ['simple-3p.pdf', 'twelve-pages.pdf']);
    const tabs = page.locator('.wb-file-tab');
    t(C, 'two preview tabs appear', await tabs.count() === 2, String(await tabs.count()));
    t(C, 'first tab selected initially', await tabs.nth(0).getAttribute('aria-selected') === 'true');
    await tabs.nth(1).click();
    await page.waitForFunction(() => (document.querySelector('[data-generic-meta]')?.textContent || '').startsWith('2/2'));
    t(C, 'tab 2 shows the second file preview', (await page.locator('[data-generic-meta]').textContent()).startsWith('2/2 · twelve-pages.pdf'), await page.locator('[data-generic-meta]').textContent());
    t(C, 'tab 2 marked selected', await tabs.nth(1).getAttribute('aria-selected') === 'true');
    await tabs.nth(0).click();
    await page.waitForFunction(() => (document.querySelector('[data-generic-meta]')?.textContent || '').includes('simple-3p.pdf'));

    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('[data-upload-again]').click();
    const chooser = await chooserPromise;
    t(C, 'Upload again opens a file chooser', Boolean(chooser));
    t(C, 'files stay listed when the chooser is cancelled', await tabs.count() === 2, String(await tabs.count()));

    await page.locator('[data-wb-run]').click();
    await page.locator('[data-wb-actions] a[download]').waitFor({ state: 'visible', timeout: 120000 });
    await page.selectOption('#wb-pdf-interleave-startWith', 'second');
    t(C, 'changing Starts with clears the previous result', await page.locator('[data-wb-actions] a[download]').count() === 0);
    await page.locator('[data-wb-run]').click();
    await page.locator('[data-wb-actions] a[download]').waitFor({ state: 'visible', timeout: 120000 });
    const rerun = await downloadResult(page);
    const expectedSecond = interleave(await fingerprintsOfFile('simple-3p.pdf'), await fingerprintsOfFile('twelve-pages.pdf'), 'second');
    t(C, 'rerun with Starts with=second begins with file 2 page 1', !firstDiff(await fingerprints(rerun.bytes), expectedSecond), firstDiff(await fingerprints(rerun.bytes), expectedSecond));
    await page.selectOption('#wb-pdf-interleave-startWith', 'first');
    await page.locator('[data-wb-run]').click();
    await page.locator('[data-wb-actions] a[download]').waitFor({ state: 'visible', timeout: 120000 });

    const exportTrigger = page.getByRole('button', { name: 'Export As' });
    await exportTrigger.click();
    const menu = page.locator('[data-compress-export-menu]');
    t(C, 'Export As opens its menu', await menu.isVisible());
    t(C, 'menu offers jpg and png', JSON.stringify((await menu.getByRole('menuitem').allTextContents()).map(norm)) === JSON.stringify(['Image (.jpg)', 'Image (.png)']), (await menu.getByRole('menuitem').allTextContents()).join('|'));
    await menu.getByRole('menuitem', { name: 'Image (.jpg)' }).press('Escape');
    t(C, 'Escape closes the export menu', await menu.isHidden());
    await exportTrigger.click();
    const [exported] = await Promise.all([
      page.waitForEvent('download', { timeout: 120000 }),
      menu.getByRole('menuitem', { name: 'Image (.jpg)' }).click(),
    ]);
    const exportBytes = await readFile(await exported.path());
    t(C, 'jpg export downloads a nonempty archive', /\.(zip|jpg)$/.test(exported.suggestedFilename()) && exportBytes.length > 0, `${exported.suggestedFilename()} ${exportBytes.length} bytes`);

    await page.getByRole('button', { name: /^Print result/ }).click();
    const printed = await page.waitForFunction(() => /Print dialog requested|Preparing print/.test(document.querySelector('[data-wb-status]')?.textContent || ''), null, { timeout: 120000 }).then(() => true).catch(() => false);
    t(C, 'Print result reaches the print status', printed, norm(await page.locator('[data-wb-status]').textContent()));

    await page.getByRole('button', { name: 'Delete result' }).click();
    await page.waitForFunction(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage === 'app-empty');
    t(C, 'Delete result clears the result and files', await page.locator('[data-wb-actions] a[download]').count() === 0 && await page.locator('.wb-file-tab').count() === 0);

    await chooseFiles(page, ['one-page.pdf', 'simple-3p.pdf']);
    await page.locator('[data-app-reset]').click();
    await page.waitForFunction(() => document.querySelector('form[data-workbench-tool]')?.dataset.wbStage === 'app-empty');
    t(C, 'header Reset returns to the empty picker', await page.locator('.wb-file-tab').count() === 0);
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

// ── Layout at 1440x1000 and 390x844 ─────────────────────────────────────────
async function layoutState(page, C, label, selectors) {
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    bodyScrollW: document.body.scrollWidth,
    innerW: window.innerWidth,
  }));
  t(C, `${label}: no horizontal page overflow`, metrics.scrollW <= metrics.clientW + 1 && metrics.bodyScrollW <= metrics.innerW + 1, JSON.stringify(metrics));
  const entries = await page.evaluate((sels) => sels.flatMap((sel, order) => [...document.querySelectorAll(sel)].map((el) => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || r.width === 0 || r.height === 0) return null;
    return { sel, order, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
  }).filter(Boolean)), selectors);
  const offscreen = entries.filter((b) => b.left < -1 || b.right > metrics.innerW + 1);
  t(C, `${label}: key controls inside the viewport`, offscreen.length === 0, offscreen.map((b) => `${b.sel} ${b.left}..${b.right}`).join('; '));
  // Compare unrelated controls only: a child control inside its own container is not an overlap bug.
  const boxes = await page.evaluate((sels) => sels.flatMap((sel) => [...document.querySelectorAll(sel)].map((el) => ({ el, sel }))), selectors);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]; const b = boxes[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ra = a.el.getBoundingClientRect(); const rb = b.el.getBoundingClientRect();
      if (ra.width === 0 || rb.width === 0) continue;
      const overlap = ra.left < rb.right && rb.left < ra.right && ra.top < rb.bottom && rb.top < ra.bottom;
      if (overlap) t(C, `${label}: controls do not overlap`, false, `${a.sel} vs ${b.sel}`);
    }
  }
  return entries;
}

async function layoutCase(browser) {
  const LONG_NAME = 'this-is-an-extremely-long-file-name-that-keeps-going-and-going-for-the-pdf-interleave-audit-fixture-2026.pdf';
  await mkdir(path.join(HERE, 'fixtures'), { recursive: true });
  await copyFile(fx('simple-3p.pdf'), path.join(HERE, 'fixtures', LONG_NAME));
  for (const [vpName, viewport] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
    const C = `layout ${vpName}`;
    const { page, context, errors } = await openApp(browser, viewport);
    try {
      await layoutState(page, C, 'app empty', ['[data-wb-drop]', '.wb-drop-choose', '[data-wb-run]']);
      await shot(page, `${C}-app-empty`);
      await chooseFiles(page, ['simple-3p.pdf', 'twelve-pages.pdf']);
      await page.waitForTimeout(400);
      await layoutState(page, C, 'app with files', ['[data-wb-drop]', '#wb-pdf-interleave-startWith', '[data-wb-run]', '.wb-file-tabs']);
      await shot(page, `${C}-app-files`);
      await page.locator('#wb-pdf-interleave-file').setInputFiles([path.join(HERE, 'fixtures', LONG_NAME), fx('twelve-pages.pdf')]);
      await page.waitForTimeout(500);
      await layoutState(page, C, 'app with long filename', ['[data-wb-drop]', '#wb-pdf-interleave-startWith', '[data-wb-run]', '.wb-file-tabs', '.wb-file-tab']);
      await shot(page, `${C}-app-long-filename`);
      await page.locator('#wb-pdf-interleave-file').setInputFiles([fx('simple-3p.pdf'), fx('twelve-pages.pdf')]);
      await page.waitForTimeout(400);
      await runTool(page);
      await page.locator('[data-wb-actions] a[download]').waitFor({ state: 'visible', timeout: 120000 });
      await layoutState(page, C, 'app result', ['[data-wb-actions] a[download]', '[data-wb-run]', '#wb-pdf-interleave-startWith', '.editor-secondary-row']);
      await shot(page, `${C}-app-result`);
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }
  for (const [vpName, viewport] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
    const C = `landing ${vpName}`;
    const { page, context, errors } = await openApp(browser, viewport, '/pdf-tools/pdf-interleave/');
    try {
      t(C, 'landing title is the interleave tool', /Interleave/i.test(await page.locator('h1').first().textContent()), await page.locator('h1').first().textContent());
      await layoutState(page, C, 'landing', ['[data-wb-drop]', '.wb-drop-choose', '[data-wb-run]']);
      await shot(page, `${C}-landing`);
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }
}

// ── Runner ─────────────────────────────────────────────────────────────────
const browser = await chromium.launch();
try {
  const pairs = [
    ['same sizes, different page counts', ['simple-3p.pdf', 'twelve-pages.pdf'], {}],
    ['file order swap', ['twelve-pages.pdf', 'simple-3p.pdf'], {}],
    ['Starts with second', ['simple-3p.pdf', 'twelve-pages.pdf'], { startWith: 'second' }],
    ['uneven stacks, Starts with second', ['mixed-sizes.pdf', 'one-page.pdf'], { startWith: 'second' }],
    ['1-page + 60-page', ['one-page.pdf', 'sixty-pages.pdf'], {}],
    ['multi-feature images + tables', ['images.pdf', 'tables.pdf'], {}],
    ['rotated + acroform', ['rotated.pdf', 'acroform.pdf'], {}],
    ['attachment + scanned', ['attachment.pdf', 'scanned.pdf'], {}],
    ['blank-mixed + simple', ['blank-mixed.pdf', 'simple-3p.pdf'], {}],
    ['mixed sizes + rotated', ['mixed-sizes.pdf', 'rotated.pdf'], {}],
    ['same file twice', ['simple-3p.pdf', 'simple-3p.pdf'], {}],
    ['twelve + sixty', ['twelve-pages.pdf', 'sixty-pages.pdf'], {}],
    ['landing route run', ['simple-3p.pdf', 'one-page.pdf'], { route: '/pdf-tools/pdf-interleave/' }],
  ];
  for (const [name, files, opts] of pairs) {
    try { await pairCase(browser, name, files, opts); } catch (e) { t(name, 'case completed', false, e.stack || String(e)); }
  }

  for (const [name, files] of [
    ['invalid: 1 file', ['simple-3p.pdf']],
    ['invalid: corrupt among valid', ['simple-3p.pdf', 'corrupt.pdf']],
    ['invalid: corrupt first', ['corrupt.pdf', 'simple-3p.pdf']],
    ['invalid: zero-byte among valid', ['simple-3p.pdf', 'zero-byte.pdf']],
    ['invalid: not-a-pdf among valid', ['simple-3p.pdf', 'not-a-pdf.pdf']],
  ]) {
    try { await errorCase(browser, name, files, true); } catch (e) { t(name, 'case completed', false, e.stack || String(e)); }
  }
  for (const [name, files] of [
    ['invalid: 3 files', ['simple-3p.pdf', 'one-page.pdf', 'twelve-pages.pdf']],
  ]) {
    try { await errorCase(browser, name, files, false); } catch (e) { t(name, 'case completed', false, e.stack || String(e)); }
  }
  for (const [name, files, opts] of [
    ['encrypted: protected among valid', ['simple-3p.pdf', 'protected.pdf'], {}],
    ['encrypted: protected first', ['protected.pdf', 'simple-3p.pdf'], {}],
    ['encrypted: AES protected-with-content among valid', ['simple-3p.pdf', path.join(HERE, 'fixtures/protected-with-content.pdf')], { protectedName: path.join(HERE, 'fixtures/protected-with-content.pdf'), password: 'audit-secret-1' }],
    ['encrypted: RC4 protected-with-content among valid', ['simple-3p.pdf', path.join(HERE, 'fixtures/protected-rc4-with-content.pdf')], { protectedName: path.join(HERE, 'fixtures/protected-rc4-with-content.pdf'), password: 'audit-secret-1' }],
  ]) {
    try { await protectedCase(browser, name, files, opts); } catch (e) { t(name, 'case completed', false, e.stack || String(e)); }
  }

  try { await controlsCase(browser); } catch (e) { t('controls', 'case completed', false, e.stack || String(e)); }
  try { await layoutCase(browser); } catch (e) { t('layout', 'case completed', false, e.stack || String(e)); }
} finally {
  await browser.close();
}
const failed = checks.filter((c) => !c.pass);
const summary = { total: checks.length, passed: checks.length - failed.length, failed: failed.length, failures: failed };
await writeFile(path.join(HERE, 'report.json'), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed}/${summary.total} checks passed, ${failed.length} failed`);
if (failed.length) {
  console.log('\nFAILURES:');
  for (const f of failed) console.log(`- [${f.case}] ${f.name} :: ${f.detail}`);
}
process.exitCode = failed.length ? 1 : 0;
