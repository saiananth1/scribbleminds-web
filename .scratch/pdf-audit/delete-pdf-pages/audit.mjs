// Delete PDF Pages (app route) audit: corpus inputs, invalid selections, controls,
// download verification (pdf-lib page count + pdfjs per-page text), console/network capture.
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/delete-pdf-pages');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads');
await mkdir(SHOTS, { recursive: true });
await mkdir(DL, { recursive: true });

const MIN_CORPUS = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'twelve-pages.pdf', 'corrupt.pdf',
  'zero-byte.pdf', 'protected.pdf',
];
const EXTRA_CORPUS = ['one-page.pdf', 'sixty-pages.pdf', 'blank-mixed.pdf', 'not-a-pdf.pdf'];
const CORPUS_FILES = [...MIN_CORPUS, ...EXTRA_CORPUS];

const report = [];
const logsPerCase = [];
function record(caseName, file, expected, actual, extra = {}) {
  const ok = actual === expected || (Array.isArray(expected) && expected.includes(actual));
  report.push({ case: caseName, file, expected, actual, ok, ...extra });
  if (!ok) console.log(`FAIL [${caseName}] ${file}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
}

async function pdfTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const texts = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(' ').replace(/\s+/g, ' ').trim());
    }
    return texts;
  } finally {
    await task.destroy();
  }
}

async function verifyPdf(file, expectedTexts) {
  const bytes = await readFile(file);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pageCount = doc.getPageCount();
  const texts = await pdfTexts(bytes);
  const pagesOk = pageCount === expectedTexts.length;
  const textsOk = pagesOk && texts.every((t, i) => t === expectedTexts[i]);
  return { pageCount, expectedPages: expectedTexts.length, pagesOk, textsOk, texts };
}

const browser = await chromium.launch();

async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const logs = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => logs.pageErrors.push(e.message));
  page.on('requestfailed', (r) => logs.requestFailed.push(`${r.url()} ${r.failure()?.errorText}`));
  await page.addInitScript(() => {
    window.__printed = 0;
    window.print = () => { window.__printed += 1; };
  });
  await page.goto(`${BASE}/app/delete-pdf-pages/`, { waitUntil: 'networkidle' });
  return { page, logs };
}

function attachCaseLogs(name, logs) {
  const bad = logs.consoleErrors.length || logs.pageErrors.length || logs.requestFailed.length;
  if (bad) logsPerCase.push({ case: name, ...logs });
}

const statusText = (page) => page.locator('[data-status]').innerText().catch(() => '');
const errorText = (page) => page.locator('[data-error]').innerText().catch(() => '');
const rows = (page) => page.locator('[data-list] > li').count();

async function waitOpened(page) {
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('[data-list] li').length;
    const err = document.querySelector('[data-error]')?.textContent?.trim();
    const choose = document.querySelector('[data-choose]');
    return (rows > 0 || err) && choose && !choose.disabled;
  }, null, { timeout: 30000 });
  await page.waitForTimeout(150);
}

async function upload(page, file) {
  await page.locator('input[type=file]').setInputFiles(path.join(CORPUS, file));
  await waitOpened(page);
}

async function runAndWait(page) {
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-error]')?.textContent?.trim();
    const results = document.querySelector('[data-results]');
    const busy = document.querySelector('[data-controls]')?.getAttribute('aria-busy') === 'true';
    return (err || (results && !results.hidden)) && !busy;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(100);
}

async function saveBlobDownload(page, dest) {
  const b64 = await page.evaluate(async () => {
    const link = document.querySelector('[data-downloads] a[download]');
    if (!link) return null;
    const res = await fetch(link.href);
    const bytes = new Uint8Array(await res.arrayBuffer());
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(bin);
  });
  if (!b64) return null;
  await writeFile(dest, Buffer.from(b64, 'base64'));
  return dest;
}

// ---------------- Corpus sweep ----------------
const openResults = {};
for (const file of CORPUS_FILES) {
  const { page, logs } = await newPage();
  try {
    const inputBytes = await readFile(path.join(CORPUS, file));
    const inputTexts = await (async () => { try { return await pdfTexts(inputBytes); } catch { return null; } })();
    await upload(page, file);
    const rowCount = await rows(page);
    const err = await errorText(page);
    const st = await statusText(page);
    openResults[file] = { rowCount, error: err, status: st };

    if (rowCount === 0) {
      record('corpus-open-rejects', file, 'error-shown', err ? 'error-shown' : 'silent', { errorText: err, status: st });
      // zero-byte is rejected before opening; corrupt/not-a-pdf/protected fail to open.
      continue;
    }
    record('corpus-open', file, 'opened', 'opened', { rowCount, status: st });

    // Invalid: empty selection
    await page.locator('[data-run]').click();
    await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent?.trim().length > 0, null, { timeout: 15000 });
    record('empty-selection', file, 'Select at least one page to continue.', await errorText(page));

    // Invalid: every page selected
    await page.locator('[data-select-all]').click();
    const allStatus = await statusText(page);
    record('select-all-status', file, `${rowCount} of ${rowCount} pages selected.`, allStatus);
    await page.locator('[data-run]').click();
    await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent?.trim().length > 0, null, { timeout: 15000 });
    record('delete-every-page', file, 'Keep at least one page in the PDF.', await errorText(page));

    // Valid delete when possible
    if (rowCount > 1) {
      await page.locator('[data-select-none]').click();
      const toDelete = rowCount >= 4 ? [1, Math.ceil(rowCount / 2), rowCount] : [rowCount];
      const unique = [...new Set(toDelete)].sort((a, b) => a - b);
      for (const n of unique) await page.locator(`input[aria-label="Select page ${n}"]`).check();
      const countStatus = await statusText(page);
      record('selection-status', file, `${unique.length} of ${rowCount} pages selected.`, countStatus);
      await runAndWait(page);
      const runErr = await errorText(page);
      if (runErr) {
        record('valid-delete', file, 'results', `error: ${runErr}`);
      } else {
        const dest = path.join(DL, `${path.basename(file, '.pdf')}-deleted.pdf`);
        const saved = await saveBlobDownload(page, dest);
        if (!saved) {
          record('valid-delete', file, 'download-saved', 'no-download-link');
        } else {
          const expected = inputTexts.filter((_, i) => !unique.includes(i + 1));
          const check = await verifyPdf(saved, expected);
          record('valid-delete-pages', file, true, check.pagesOk, { pageCount: check.pageCount, expected: check.expectedPages });
          record('valid-delete-text', file, true, check.textsOk);
          if (!check.textsOk) {
            console.log('  expected texts', expected);
            console.log('  actual texts  ', check.texts);
          }
        }
        // Result chrome controls
        const exportTrigger = page.getByRole('button', { name: 'Export As' });
        if (await exportTrigger.isVisible()) {
          await exportTrigger.click();
          const menuVisible = await page.locator('[data-compress-export-menu]').isVisible();
          record('export-menu-opens', file, true, menuVisible);
          await page.keyboard.press('Escape');
        }
        // Delete result (icon) starts over
        const delResult = page.getByRole('button', { name: 'Delete result' });
        if (await delResult.isVisible()) {
          await delResult.click();
          record('delete-result-resets', file, true, (await rows(page)) === 0);
        }
      }
    }
  } catch (cause) {
    record('corpus-sweep-exception', file, 'no-exception', `exception: ${String(cause.message).slice(0, 200)}`);
  }
  attachCaseLogs(`corpus:${file}`, logs);
  await page.close();
}

// ---------------- Controls & preview on twelve-pages ----------------
{
  const { page, logs } = await newPage();
  try {
    // Choose PDF via real file chooser (visible only before a file is loaded)
    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('[data-choose]').click();
    const chooser = await chooserPromise;
    await chooser.setFiles(path.join(CORPUS, 'twelve-pages.pdf'));
    await waitOpened(page);
    record('choose-button-loads', 'twelve-pages.pdf', 12, await rows(page));
    // Preview drawer
    await page.getByRole('button', { name: 'Preview page 1', exact: true }).click();
    const drawerVisible = await page.locator('[data-preview-drawer]').isVisible();
    record('preview-opens', 'twelve-pages.pdf', true, drawerVisible);
    await page.waitForTimeout(500);
    const zoomBefore = await page.locator('[data-zoom]').innerText();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    const zoomIn = await page.locator('[data-zoom]').innerText();
    record('preview-zoom-in', 'twelve-pages.pdf', '125%', zoomIn);
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await page.getByRole('button', { name: 'Zoom out' }).click();
    const zoomOut = await page.locator('[data-zoom]').innerText();
    record('preview-zoom-out', 'twelve-pages.pdf', '75%', zoomOut);
    await page.getByRole('button', { name: 'Fit width' }).click();
    record('preview-fit-runs', 'twelve-pages.pdf', true, (await page.locator('[data-zoom]').innerText()).endsWith('%'));
    await page.getByRole('button', { name: 'Preview page 5', exact: true }).click();
    await page.waitForTimeout(400);
    record('preview-row-5-current', 'twelve-pages.pdf', 'true', await page.getByRole('button', { name: 'Preview page 5', exact: true }).getAttribute('aria-current'));
    await page.getByRole('button', { name: 'Close preview' }).click();
    record('preview-closes', 'twelve-pages.pdf', false, await page.locator('[data-preview-drawer]').isVisible());

    // Clear page selection + Select all toggles
    await page.locator('[data-select-all]').click();
    record('select-all-checks', 'twelve-pages.pdf', 12, await page.locator('input[type=checkbox]:checked').count());
    await page.locator('[data-select-none]').click();
    record('clear-selection-unchecks', 'twelve-pages.pdf', 0, await page.locator('input[type=checkbox]:checked').count());

    // Upload again
    const chooser2Promise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload again' }).click();
    const chooser2 = await chooser2Promise;
    await chooser2.setFiles(path.join(CORPUS, 'one-page.pdf'));
    await waitOpened(page);
    record('upload-again-loads', 'one-page.pdf', 1, await rows(page));

    // Reset tool (visible once a file is loaded)
    await page.getByRole('button', { name: 'Reset tool' }).click();
    record('reset-tool', 'one-page.pdf', 0, await rows(page));

    // Result chrome: delete one page, then Export As / Print / Delete result
    await upload(page, 'twelve-pages.pdf');
    await page.locator('input[aria-label="Select page 3"]').check();
    await runAndWait(page);
    const exportTrigger = page.getByRole('button', { name: 'Export As' });
    record('export-trigger-visible', 'twelve-pages.pdf', true, await exportTrigger.isVisible(), {
      diagnostic: await page.evaluate(() => ({
        status: document.querySelector('[data-status]')?.textContent,
        error: document.querySelector('[data-error]')?.textContent,
        resultsHidden: document.querySelector('[data-results]')?.hidden,
        rows: document.querySelectorAll('[data-list] li').length,
        checked: document.querySelectorAll('input[type=checkbox]:checked').length,
      })),
    });
    await exportTrigger.click();
    record('export-menu-opens', 'twelve-pages.pdf', true, await page.locator('[data-compress-export-menu]').isVisible());
    const pngItem = page.getByRole('menuitem', { name: 'Image (.png)' });
    const pngDownload = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await pngItem.click();
    const png = await pngDownload;
    if (png) await png.saveAs(path.join(DL, 'export-png.out'));
    await page.waitForFunction(() => /Exported/.test(document.querySelector('[data-status]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
    record('export-png', 'twelve-pages.pdf', 'Exported 11 PNG images as a ZIP file.', await statusText(page));
    await page.getByRole('button', { name: /Print result/ }).click();
    await page.waitForFunction(() => window.__printed > 0, null, { timeout: 30000 }).catch(() => {});
    record('print-result', 'twelve-pages.pdf', 1, await page.evaluate(() => window.__printed));
    await page.getByRole('button', { name: 'Delete result' }).click();
    record('delete-result-resets', 'twelve-pages.pdf', 0, await rows(page));
  } catch (cause) {
    record('controls-exception', 'twelve-pages.pdf', 'no-exception', `exception: ${String(cause.message).slice(0, 200)}`);
  }
  attachCaseLogs('controls', logs);
  await page.close();
}

// ---------------- Drag & drop ----------------
{
  const { page, logs } = await newPage();
  try {
    const b64 = (await readFile(path.join(CORPUS, 'simple-3p.pdf'))).toString('base64');
    await page.evaluate((data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const file = new File([bytes], 'simple-3p.pdf', { type: 'application/pdf' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const drop = document.querySelector('[data-drop]');
      drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, b64);
    await waitOpened(page);
    record('drag-drop-loads', 'simple-3p.pdf', 3, await rows(page));
  } catch (cause) {
    record('drag-drop-exception', 'simple-3p.pdf', 'no-exception', `exception: ${String(cause.message).slice(0, 200)}`);
  }
  attachCaseLogs('drag-drop', logs);
  await page.close();
}

// ---------------- sixty-pages limits ----------------
{
  const { page, logs } = await newPage();
  try {
    await upload(page, 'sixty-pages.pdf');
    record('sixty-pages-opens', 'sixty-pages.pdf', 60, await rows(page));
    await page.locator('[data-select-all]').click();
    await page.locator('[data-run]').click();
    await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent?.trim().length > 0, null, { timeout: 30000 });
    record('sixty-all-selected', 'sixty-pages.pdf', 'Keep at least one page in the PDF.', await errorText(page));
  } catch (cause) {
    record('sixty-exception', 'sixty-pages.pdf', 'no-exception', `exception: ${String(cause.message).slice(0, 200)}`);
  }
  attachCaseLogs('sixty-pages', logs);
  await page.close();
}

await browser.close();

const failed = report.filter((r) => !r.ok);
const out = { summary: { cases: report.length, failed: failed.length }, failed, cases: report, logIssues: logsPerCase, openResults };
await writeFile(path.join(OUT, 'audit-report.json'), JSON.stringify(out, null, 2));
console.log(`\nDONE ${report.length} cases, ${failed.length} failed`);
for (const f of failed) console.log(JSON.stringify(f));
console.log('LOG ISSUES:', JSON.stringify(logsPerCase, null, 1));
