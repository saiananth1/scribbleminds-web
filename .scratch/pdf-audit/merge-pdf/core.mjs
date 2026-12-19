// Functional audit of Merge PDFs on the public route (desktop 1440x1000).
// Run from the repo root: node .scratch/pdf-audit/merge-pdf/core.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BASE, SHOTS, fixture, watch, pdfInfo, pageTexts, fileInfo, expectedFrom } from './lib.mjs';

const ROUTE = '/pdf-tools/merge-pdf/';
const VIEWPORT = { width: 1440, height: 1000 };
const checks = [];
function t(caseName, name, cond, detail = '') {
  checks.push({ case: caseName, name, pass: Boolean(cond), detail: String(detail) });
  const mark = cond ? 'ok  ' : 'FAIL';
  console.log(`${mark} [${caseName}] ${name}${cond || !detail ? '' : ` :: ${detail}`}`);
}
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
const eqArray = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const arrDiff = (actual, expected) => {
  if (actual.length !== expected.length) return `length ${actual.length} !== ${expected.length}`;
  const i = actual.findIndex((v, idx) => v !== expected[idx]);
  return i === -1 ? '' : `first diff @${i}: ${JSON.stringify(actual[i])} !== ${JSON.stringify(expected[i])}`;
};

async function openPage(browser) {
  const context = await browser.newContext({ viewport: VIEWPORT, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  watch(page, errors);
  await page.goto(BASE + ROUTE, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-pdf-workspace="merge"]').waitFor();
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-choose]');
    return b && !b.disabled;
  });
  return { page, context, errors };
}

async function upload(page, names, button = 'Choose PDFs') {
  const files = names.map((n) => (n.startsWith('/') ? n : fixture(n)));
  const btn = page.getByRole('button', { name: button, exact: true }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
  await chooser.setFiles(files);
}

async function waitResolved(page, count, { unreadable = false, totals = true, expect = null } = {}) {
  await page.waitForFunction(({ count, unreadable, totals, expect }) => {
    const rows = [...document.querySelectorAll('ol[data-list] > li:not(.pdf-add-card-item)')];
    if (rows.length !== count) return false;
    const caps = rows.map((r) => r.querySelector('[data-merge-caption]')?.textContent || '');
    if (!caps.every((c) => /(?:\d+ pages?|\? pages)$/.test(c))) return false;
    if (expect) {
      return expect.every((want, i) => (want === null ? caps[i].endsWith('? pages') : caps[i].endsWith(want)));
    }
    if (!totals) return true;
    const status = document.querySelector('[data-status]')?.textContent || '';
    return unreadable ? caps.some((c) => c.endsWith('? pages')) : /of 100 pages/.test(status);
  }, { count, unreadable, totals, expect }, { timeout: 90000 });
}

const uiOrder = (page) => page.$$eval('ol[data-list] [data-merge-caption]', (els) => els.map((e) => e.textContent));

async function mergeAndDownload(page, timeout = 120000) {
  await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
  const link = page.locator('[data-downloads] a[download="merged.pdf"]');
  await link.waitFor({ state: 'visible', timeout });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const filePath = await download.path();
  return { name: download.suggestedFilename(), bytes: await readFile(filePath) };
}

async function mergeExpectError(page, expected, timeout = 120000) {
  await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
  await page.waitForFunction((exp) => (document.querySelector('[data-error]')?.textContent || '').includes(exp), expected, { timeout });
  return norm(await page.locator('[data-error]').textContent());
}

async function compareOutput(caseName, page, bytes, infos) {
  const expected = expectedFrom(infos);
  const info = await pdfInfo(bytes);
  t(caseName, `pdf-lib re-open: ${info.pageCount} pages (expected ${expected.pageCount})`, info.pageCount === expected.pageCount, `${info.pageCount}`);
  const texts = await pageTexts(bytes);
  t(caseName, `pdfjs re-open: ${texts.length} pages`, texts.length === expected.pageCount, `${texts.length}`);
  t(caseName, 'page text order matches chosen file order', eqArray(texts, expected.texts), arrDiff(texts, expected.texts));
  const sizeMismatch = info.pages.map((p, i) => ({ p, e: expected.pages[i], i })).find(({ p, e }) => !e || p.width !== e.width || p.height !== e.height || p.rotation !== e.rotation);
  t(caseName, 'page sizes and rotations preserved in order', !sizeMismatch,
    sizeMismatch ? `page ${sizeMismatch.i + 1}: got ${JSON.stringify(sizeMismatch.p)} expected ${JSON.stringify(sizeMismatch.e)}` : '');
  return info;
}

async function caseTwoFileMerge(browser) {
  const C = 'two-file merge';
  const { page, context, errors } = await openPage(browser);
  try {
    await upload(page, ['simple-3p.pdf', 'twelve-pages.pdf']);
    await waitResolved(page, 2);
    const captions = await uiOrder(page);
    t(C, 'row 1 caption names simple-3p.pdf with 3 pages', /simple-3p\.pdf.*3 pages/.test(captions[0]), captions[0]);
    t(C, 'row 2 caption names twelve-pages.pdf with 12 pages', /twelve-pages\.pdf.*12 pages/.test(captions[1]), captions[1]);
    const status = norm(await page.locator('[data-status]').textContent());
    t(C, 'status shows 2 files · 15 of 100 pages', /^2 files · 15 of 100 pages · .+ of 50 MB$/.test(status), status);
    const tally = page.locator('[data-merge-tally]');
    t(C, 'tally panel visible after adding files', await tally.isVisible());
    t(C, 'tally line mirrors the status', norm(await tally.locator('[data-merge-tally-line]').textContent()) === status);
    t(C, 'ordering hint visible', /List order is the merged order/.test(await tally.locator('[data-merge-hint]').textContent()));
    t(C, 'no tally warning at 2 files/15 pages', await tally.locator('[data-merge-warn]').isHidden());
    const mergeButton = page.getByRole('button', { name: 'Merge PDFs', exact: true });
    t(C, 'Merge PDFs enabled with 2 files', await mergeButton.isEnabled());

    const result = await mergeAndDownload(page);
    t(C, 'download filename is merged.pdf', result.name === 'merged.pdf', result.name);
    t(C, 'downloaded bytes are a nonempty PDF', result.bytes.length > 0 && result.bytes.subarray(0, 5).toString() === '%PDF-', `${result.bytes.length} bytes`);
    const [a, b] = [await fileInfo('simple-3p.pdf'), await fileInfo('twelve-pages.pdf')];
    await compareOutput(C, page, result.bytes, [a, b]);
    t(C, 'result summary shows the merged size', /\d+(\.\d+)?\s*(B|KB|MB)/.test(norm(await page.locator('[data-result-summary]').textContent())), norm(await page.locator('[data-result-summary]').textContent()));
    const continueLinks = page.locator('[data-result-continue] a');
    t(C, 'three continue links appear after merge', await continueLinks.count() === 3, String(await continueLinks.count()));
    const continueNames = (await continueLinks.allTextContents()).map((n) => norm(n).replace(/›$/, '').trim());
    t(C, 'continue links are Reorder/Split/Compress', eqArray(continueNames, ['Reorder pages', 'Split PDF', 'Compress PDF']), continueNames.join('|'));
    await page.screenshot({ path: path.join(SHOTS, 'two-file-result.png'), fullPage: true });
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

async function caseTwelveFiles(browser) {
  const C = 'twelve files';
  const { page, context, errors } = await openPage(browser);
  const names = ['one-page.pdf', 'scanned.pdf', 'acroform.pdf', 'attachment.pdf', 'images.pdf', 'tables.pdf',
    'simple-3p.pdf', 'rotated.pdf', 'blank-mixed.pdf', 'mixed-sizes.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf'];
  try {
    await upload(page, names);
    await waitResolved(page, 12);
    t(C, '12 rows listed', (await uiOrder(page)).length === 12);
    const status = norm(await page.locator('[data-status]').textContent());
    t(C, 'status shows 12 files · 96 of 100 pages', /^12 files · 96 of 100 pages · /.test(status), status);
    t(C, 'tally warns about being near the page limit', /Near the 100-page limit at 96 pages/.test(await page.locator('[data-merge-warn]').textContent()));
    t(C, 'merge button enabled at 12 files', await page.getByRole('button', { name: 'Merge PDFs', exact: true }).isEnabled());
    const result = await mergeAndDownload(page);
    const infos = [];
    for (const name of names) infos.push(await fileInfo(name));
    await compareOutput(C, page, result.bytes, infos);
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

async function caseMixed(browser) {
  const C = 'mixed sizes/rotations';
  const { page, context, errors } = await openPage(browser);
  try {
    await upload(page, ['mixed-sizes.pdf', 'rotated.pdf']);
    await waitResolved(page, 2);
    const result = await mergeAndDownload(page);
    const infos = [await fileInfo('mixed-sizes.pdf'), await fileInfo('rotated.pdf')];
    const info = await compareOutput(C, page, result.bytes, infos);
    t(C, 'merged page 1 keeps 612x792 portrait from mixed-sizes', info.pages[0].width === 612 && info.pages[0].height === 792, JSON.stringify(info.pages[0]));
    t(C, 'merged page 4 keeps 792x612 landscape from mixed-sizes', info.pages[3].width === 792 && info.pages[3].height === 612, JSON.stringify(info.pages[3]));
    t(C, 'rotations 0/90/180/270 follow on pages 6-9', eqArray(info.pages.slice(5).map((p) => p.rotation), [0, 90, 180, 270]), info.pages.slice(5).map((p) => p.rotation).join(','));
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

async function caseEncrypted(browser) {
  const C = 'encrypted among valid';
  const { page, context, errors } = await openPage(browser);
  try {
    await upload(page, ['simple-3p.pdf', 'protected.pdf', 'one-page.pdf']);
    await waitResolved(page, 3, { unreadable: true, expect: ['3 pages', null, '1 page'] });
    const captions = await uiOrder(page);
    t(C, 'protected.pdf row shows ? pages', /\? pages$/.test(captions[1]), captions[1]);
    t(C, 'tally warns the unreadable file may be password-protected', /could not be read here/.test(await page.locator('[data-merge-warn]').textContent()));
    const err = await mergeExpectError(page, 'This PDF is encrypted. Choose an unlocked copy and try again.');
    t(C, 'exact encrypted-file error shown', err === 'This PDF is encrypted. Choose an unlocked copy and try again.', err);
    t(C, 'no download row after failure', await page.locator('[data-downloads] li').count() === 0);
    t(C, 'results section stays hidden', await page.locator('[data-results]').isHidden());
    await page.screenshot({ path: path.join(SHOTS, 'encrypted-error.png'), fullPage: true });
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

async function caseCorrupt(browser) {
  const C = 'corrupt among valid';
  const { page, context, errors } = await openPage(browser);
  try {
    await upload(page, ['simple-3p.pdf', 'corrupt.pdf', 'one-page.pdf']);
    await waitResolved(page, 3, { unreadable: true, expect: ['3 pages', null, '1 page'] });
    const err = await mergeExpectError(page, 'This PDF could not be read. Try saving a fresh copy in your PDF reader.');
    t(C, 'exact unreadable-file error shown', err === 'This PDF could not be read. Try saving a fresh copy in your PDF reader.', err);
    t(C, 'no download row after failure', await page.locator('[data-downloads] li').count() === 0);
    await page.screenshot({ path: path.join(SHOTS, 'corrupt-error.png'), fullPage: true });
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

async function caseReorderRemove(browser) {
  const C = 'reorder/remove';
  const { page, context, errors } = await openPage(browser);
  try {
    await upload(page, ['simple-3p.pdf', 'twelve-pages.pdf', 'one-page.pdf']);
    await waitResolved(page, 3);
    const names = async () => (await uiOrder(page)).map((c) => c.replace(/^\d+\.\s*/, '').split(' · ')[0]);
    t(C, 'initial order is simple, twelve, one', eqArray(await names(), ['simple-3p.pdf', 'twelve-pages.pdf', 'one-page.pdf']), (await names()).join(','));

    await page.getByRole('button', { name: 'Move twelve-pages.pdf up' }).click();
    t(C, 'move up reorders to twelve, simple, one', eqArray(await names(), ['twelve-pages.pdf', 'simple-3p.pdf', 'one-page.pdf']), (await names()).join(','));
    t(C, 'move announces position 1', /twelve-pages\.pdf moved to position 1\./.test(norm(await page.locator('[data-status]').textContent())));

    await page.getByRole('button', { name: 'Move one-page.pdf up' }).click();
    t(C, 'move up reorders to twelve, one, simple', eqArray(await names(), ['twelve-pages.pdf', 'one-page.pdf', 'simple-3p.pdf']), (await names()).join(','));
    await page.getByRole('button', { name: 'Move one-page.pdf down' }).click();
    t(C, 'move down restores twelve, simple, one', eqArray(await names(), ['twelve-pages.pdf', 'simple-3p.pdf', 'one-page.pdf']), (await names()).join(','));

    const firstUp = page.locator('ol[data-list] > li').first().getByRole('button', { name: /Move .* up/ });
    const lastDown = page.locator('ol[data-list] > li:not(.pdf-add-card-item)').last().getByRole('button', { name: /Move .* down/ });
    t(C, 'Move up disabled on first row', await firstUp.isDisabled());
    t(C, 'Move down disabled on last row', await lastDown.isDisabled());

    await page.getByRole('button', { name: 'Remove simple-3p.pdf' }).click();
    t(C, 'remove leaves twelve, one', eqArray(await names(), ['twelve-pages.pdf', 'one-page.pdf']), (await names()).join(','));
    t(C, 'remove announces and updates totals', /simple-3p\.pdf removed\..*1 file|simple-3p\.pdf removed\..*2 files/.test(norm(await page.locator('[data-status]').textContent())), norm(await page.locator('[data-status]').textContent()));
    t(C, 'focus lands on neighbouring Remove', await page.evaluate(() => document.activeElement?.getAttribute('data-remove-file') !== null && document.activeElement?.getAttribute('aria-label')?.startsWith('Remove')));

    await upload(page, ['mixed-sizes.pdf'], '+ Add PDFs');
    await waitResolved(page, 3);
    await upload(page, ['scanned.pdf'], 'Add more files');
    await waitResolved(page, 4);
    t(C, '+ Add PDFs and Add more files append rows', eqArray(await names(), ['twelve-pages.pdf', 'one-page.pdf', 'mixed-sizes.pdf', 'scanned.pdf']), (await names()).join(','));

    // Drag the last row onto the first row (HTML5 DnD handlers).
    await page.evaluate(() => {
      const rows = [...document.querySelectorAll('ol[data-list] > li:not(.pdf-add-card-item)')];
      const dt = new DataTransfer();
      rows[3].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      rows[0].dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: dt }));
      rows[0].dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt }));
      rows[3].dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    });
    t(C, 'drag reorder moves scanned.pdf to position 1', eqArray(await names(), ['scanned.pdf', 'twelve-pages.pdf', 'one-page.pdf', 'mixed-sizes.pdf']), (await names()).join(','));
    t(C, 'drag announces position 1', /scanned\.pdf moved to position 1\./.test(norm(await page.locator('[data-status]').textContent())));

    await page.getByRole('button', { name: 'Remove one-page.pdf' }).click();
    t(C, 'second remove leaves three files', eqArray(await names(), ['scanned.pdf', 'twelve-pages.pdf', 'mixed-sizes.pdf']), (await names()).join(','));

    const result = await mergeAndDownload(page);
    const infos = [await fileInfo('scanned.pdf'), await fileInfo('twelve-pages.pdf'), await fileInfo('mixed-sizes.pdf')];
    await compareOutput(C, page, result.bytes, infos);
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

async function caseInvalid(browser) {
  const C = 'invalid input';
  const { page, context, errors } = await openPage(browser);
  try {
    // One file: primary stays disabled. (With one file the status intentionally
    // reads the "choose two" prompt instead of page totals.)
    await upload(page, ['one-page.pdf']);
    await waitResolved(page, 1, { totals: false });
    t(C, '1 file: status asks for two PDFs', norm(await page.locator('[data-status]').textContent()) === 'Choose at least two PDFs to merge.', norm(await page.locator('[data-status]').textContent()));
    t(C, '1 file: Merge PDFs disabled', await page.getByRole('button', { name: 'Merge PDFs', exact: true }).isDisabled());
    t(C, '1 file: tally asks for one more PDF', /Add at least one more PDF/.test(await page.locator('[data-merge-warn]').textContent()));
    // The Clear selection button lives in .hero-controls, which CSS hides as
    // soon as the workspace is active - so it can never be clicked once shown.
    t(C, 'Clear selection is reachable once files are queued', await page.locator('[data-clear]').isVisible());

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
    // Reload aborts in-flight dev-server requests; only count errors from here on.
    let errorBaseline = errors.length;

    // Zero-byte and non-PDF are rejected at pick time.
    await upload(page, ['zero-byte.pdf']);
    t(C, 'zero-byte.pdf rejected at pick time', norm(await page.locator('[data-error]').textContent()) === 'zero-byte.pdf must be a nonempty PDF no larger than 20 MB.', norm(await page.locator('[data-error]').textContent()));
    t(C, 'zero-byte.pdf not added to the list', (await uiOrder(page)).length === 0);
    await upload(page, ['unicode.txt']);
    t(C, 'non-PDF .txt rejected at pick time', norm(await page.locator('[data-error]').textContent()) === 'unicode.txt must be a nonempty PDF no larger than 20 MB.', norm(await page.locator('[data-error]').textContent()));
    t(C, 'non-PDF .txt not added to the list', (await uiOrder(page)).length === 0);

    // 13 files: reject the batch and keep the 12 already queued. The hero
    // Choose button is collapsed once files exist, so add via the workspace.
    await upload(page, Array(12).fill('one-page.pdf'));
    await waitResolved(page, 12);
    await upload(page, ['one-page.pdf'], 'Add more files');
    t(C, '13th file: exact 12-file error', norm(await page.locator('[data-error]').textContent()) === 'Choose up to 12 PDFs and keep their combined size within 50 MB.', norm(await page.locator('[data-error]').textContent()));
    t(C, '13th file: prior 12 files retained', (await uiOrder(page)).length === 12);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
    errorBaseline = errors.length;

    // A .pdf-named file with non-PDF bytes passes pick-time but fails at merge.
    await upload(page, ['simple-3p.pdf', 'not-a-pdf.pdf']);
    await waitResolved(page, 2, { unreadable: true, expect: ['3 pages', null] });
    const err = await mergeExpectError(page, 'This file is not a readable PDF.');
    t(C, 'not-a-pdf.pdf fails at merge with the unreadable-file error', err === 'This file is not a readable PDF. Choose a valid PDF and try again.', err);
    t(C, 'no console/page/network errors', errors.slice(errorBaseline).length === 0, errors.slice(errorBaseline).join(' ;; '));
  } finally { await context.close(); }
}

async function caseResultControls(browser) {
  const C = 'result controls';
  const { page, context, errors } = await openPage(browser);
  try {
    await upload(page, ['simple-3p.pdf', 'one-page.pdf']);
    await waitResolved(page, 2);
    const result = await mergeAndDownload(page);
    t(C, '4-page merge produced', (await pdfInfo(result.bytes)).pageCount === 4);

    const exportTrigger = page.getByRole('button', { name: 'Export As' });
    t(C, 'Export As visible on result', await exportTrigger.isVisible());
    await exportTrigger.click();
    const menu = page.locator('[data-compress-export-menu]');
    t(C, 'Export As opens the menu', await menu.isVisible());
    t(C, 'menu offers jpg and png', eqArray((await menu.getByRole('menuitem').allTextContents()).map(norm), ['Image (.jpg)', 'Image (.png)']));
    await menu.getByRole('menuitem', { name: 'Image (.jpg)' }).press('Escape');
    t(C, 'Escape closes the export menu', await menu.isHidden());

    await exportTrigger.click();
    const [exportDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      menu.getByRole('menuitem', { name: 'Image (.jpg)' }).click(),
    ]);
    const exportName = exportDownload.suggestedFilename();
    const exportPath = await exportDownload.path();
    t(C, 'jpg export downloads a ZIP for 4 pages', /\.zip$/.test(exportName) && (await readFile(exportPath)).length > 0, exportName);

    await page.getByRole('button', { name: 'Print result merged.pdf' }).click();
    const printed = await page.waitForFunction(
      () => /Print dialog requested|Preparing print/.test(document.querySelector('[data-status]')?.textContent || ''),
      null, { timeout: 30000 },
    ).then(() => true).catch(() => false);
    t(C, 'Print result reaches the print-dialog status', printed, norm(await page.locator('[data-status]').textContent()));

    await page.getByRole('button', { name: 'Delete result', exact: true }).click();
    t(C, 'Delete result clears the result and files', await page.locator('[data-results]').isHidden() && (await uiOrder(page)).length === 0);
    t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
  } finally { await context.close(); }
}

const browser = await chromium.launch();
const only = process.argv[2];
try {
  for (const fn of [caseTwoFileMerge, caseTwelveFiles, caseMixed, caseEncrypted, caseCorrupt, caseReorderRemove, caseInvalid, caseResultControls]) {
    if (only && !fn.name.toLowerCase().includes(only.toLowerCase())) continue;
    try { await fn(browser); } catch (e) { t(fn.name, 'case completed', false, e.stack || String(e)); }
  }
} finally { await browser.close(); }
const failed = checks.filter((c) => !c.pass);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed, ${failed.length} failed`);
process.exitCode = failed.length ? 1 : 0;
