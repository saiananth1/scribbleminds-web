import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const OUT = path.join(ROOT, '.scratch/pdf-audit/rtf-to-pdf');
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const MEMO = path.join(ROOT, 'tests/fixtures/office/memo.rtf');
const BASE = 'http://127.0.0.1:4361';
const INVALID_FILES = ['simple-3p.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf', 'rich.html', 'unicode.txt'];
const SKIP_VALID = Boolean(process.env.SKIP_VALID);

fs.mkdirSync(OUT, { recursive: true });
const results = [];
const t0 = Date.now();
const stamp = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''} [${stamp()}]`);
}
function info(message) {
  console.log(`INFO ${message} [${stamp()}]`);
}

function instrument(page) {
  const log = { console: [], pageerror: [], requestfailed: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') log.console.push(msg.text());
  });
  page.on('pageerror', (err) => log.pageerror.push(String(err)));
  page.on('requestfailed', (req) => {
    log.requestfailed.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`);
  });
  return log;
}

async function collectBrowserLogs(log, label) {
  check(`${label}: no console errors`, log.console.length === 0, JSON.stringify(log.console.slice(0, 6)));
  check(`${label}: no page errors`, log.pageerror.length === 0, JSON.stringify(log.pageerror.slice(0, 6)));
  check(`${label}: no failed requests`, log.requestfailed.length === 0, JSON.stringify(log.requestfailed.slice(0, 6)));
}

async function overflow(page, label, screenshot) {
  const metrics = await page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 1 && rect.right > vw + 1) {
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
        offenders.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''} right=${Math.round(rect.right)}`);
      }
    }
    return {
      vw,
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      offenders: [...new Set(offenders)].slice(0, 12),
    };
  });
  check(
    `${label}: no horizontal overflow`,
    metrics.scrollWidth <= metrics.vw,
    `viewport=${metrics.vw} scrollWidth=${metrics.scrollWidth} bodyScrollWidth=${metrics.bodyScrollWidth} offenders=${JSON.stringify(metrics.offenders)}`,
  );
  if (screenshot) await page.screenshot({ path: path.join(OUT, screenshot), fullPage: true });
  return metrics;
}

async function waitEnabled(page, selector, timeout = 30_000) {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return el && !el.disabled;
  }, selector, { timeout });
}

async function choose(page, name, buffer, mimeType) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 30_000 }),
    page.getByRole('button', { name: 'Choose RTF', exact: true }).click(),
  ]);
  await chooser.setFiles({ name, mimeType, buffer });
}

async function uploadAgain(page, name, buffer, mimeType = 'text/rtf') {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 30_000 }),
    page.getByRole('button', { name: 'Upload again' }).first().click(),
  ]);
  await chooser.setFiles({ name, mimeType, buffer });
}

const workspace = (page) => page.locator('[data-generic-workspace]');
const runButton = (page) => page.locator('[data-generic-workspace] [data-run]');
const groupError = (page) => page.locator('[data-group="document"] [data-group-error]');
const alertError = (page) => page.locator('[data-error]');
const downloadLink = (page) => page.locator('[data-result-list] a[download]').first();

async function waitForOutcome(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastStatus = '';
  while (Date.now() < deadline) {
    const alert = (await alertError(page).innerText().catch(() => '')).trim();
    if (alert) return { kind: 'error', message: alert };
    if ((await downloadLink(page).count().catch(() => 0)) > 0) return { kind: 'link' };
    lastStatus = (await page.locator('[data-status]').first().innerText().catch(() => '')).trim();
    await page.waitForTimeout(1000);
  }
  return { kind: 'timeout', message: lastStatus };
}

async function readPdf(bytes) {
  const doc = await PDFDocument.load(bytes);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  try {
    const pages = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(' '));
    }
    return { pages: doc.getPageCount(), pdfjsPages: pdf.numPages, text: pages.join('\n') };
  } finally {
    await task.destroy().catch(() => {});
  }
}

function corpus(name) {
  return fs.readFileSync(path.join(CORPUS, name));
}

const browser = await chromium.launch();

// ---------------------------------------------------------------- desktop
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const log = instrument(page);

  // --- landing
  await page.goto(`${BASE}/pdf-tools/rtf-to-pdf/`, { waitUntil: 'domcontentloaded' });
  await waitEnabled(page, '[data-choose]');
  info(`landing title: ${await page.title()}`);
  info(`landing h1: ${(await page.locator('h1').first().innerText()).replace(/\s+/g, ' ')}`);
  check('landing: Choose RTF control present', await page.getByRole('button', { name: 'Choose RTF', exact: true }).isVisible());
  check('landing: file input accepts rtf', (await page.locator('input[type=file][data-file]').getAttribute('accept'))?.includes('.rtf'));
  check('landing: run control not offered before a file is chosen', !(await runButton(page).isVisible()));
  await overflow(page, 'landing desktop 1440x1000', 'desktop-landing.png');

  // --- drop zone control with an invalid document
  const dropData = await page.evaluateHandle(({ bytes, name, type }) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], name, { type }));
    return transfer;
  }, { bytes: [...corpus('rich.html')], name: 'dropped-rich.rtf', type: 'text/rtf' });
  await page.dispatchEvent('[data-group="document"] [data-drop-zone]', 'drop', { dataTransfer: dropData });
  await workspace(page).waitFor({ state: 'visible', timeout: 30_000 });
  check('drop: dropping a .rtf opens the workspace', /dropped-rich\.rtf/.test(await page.locator('[data-generic-workspace]').innerText()));
  await runButton(page).click();
  const dropOutcome = await waitForOutcome(page, 180_000);
  check('drop: invalid dropped rtf rejected with a message', dropOutcome.kind === 'error', JSON.stringify(dropOutcome));
  await page.screenshot({ path: path.join(OUT, 'desktop-drop-invalid.png'), fullPage: true });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitEnabled(page, '[data-choose]');

  const memo = fs.readFileSync(MEMO);

  // --- valid conversion, result controls
  if (!SKIP_VALID) {
    await choose(page, 'memo.rtf', memo, 'text/rtf');
    await workspace(page).waitFor({ state: 'visible', timeout: 30_000 });
    check('valid: run enabled after selection', await runButton(page).isEnabled());
    check('valid: run label is "Convert RTF to PDF"', (await runButton(page).innerText()).includes('Convert RTF to PDF'));
    check('valid: Upload again control offered', await page.getByRole('button', { name: 'Upload again' }).first().isVisible());
    await overflow(page, 'workspace desktop after selection', 'desktop-workspace-selected.png');

    // Preview zoom controls.
    const zoomLabel = page.locator('[data-generic-preview] [data-zoom-label]').first();
    if (await zoomLabel.count()) {
      const before = await zoomLabel.innerText();
      await page.locator('[data-generic-preview] button[aria-label="Zoom in"]').first().click();
      const after = await zoomLabel.innerText();
      check('preview: Zoom in changes the zoom label', before !== after, `${before} -> ${after}`);
      await page.locator('[data-generic-preview] button[aria-label="Zoom out"]').first().click();
    }

    info('starting valid conversion (LibreOffice WASM)');
    await runButton(page).click();
    const outcome = await waitForOutcome(page, 600_000);
    check('valid: conversion settles with a download link', outcome.kind === 'link', JSON.stringify(outcome));
    if (outcome.kind === 'link') {
      const link = downloadLink(page);
      check('valid: download aria-label names memo.pdf', (await link.getAttribute('aria-label')) === 'Download PDF memo.pdf', String(await link.getAttribute('aria-label')));
      check('valid: download attribute is memo.pdf', (await link.getAttribute('download')) === 'memo.pdf');
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), link.click()]);
      check('valid: suggested filename memo.pdf', download.suggestedFilename() === 'memo.pdf', download.suggestedFilename());
      const saved = path.join(OUT, 'memo-download.pdf');
      await download.saveAs(saved);
      const bytes = fs.readFileSync(saved);
      check('valid: downloaded file has %PDF- magic', bytes.subarray(0, 5).toString() === '%PDF-');
      try {
        const pdf = await readPdf(bytes);
        check('valid: re-opened PDF has at least one page', pdf.pages >= 1, `pdf-lib pages=${pdf.pages}`);
        check('valid: pdf.js page count agrees with pdf-lib', pdf.pdfjsPages === pdf.pages, `pdf.js=${pdf.pdfjsPages} pdf-lib=${pdf.pages}`);
        for (const marker of ['Scribbleminds RTF Memo', 'Paper', 'Reyes', '40', '50']) {
          check(`valid: PDF text contains "${marker}"`, pdf.text.includes(marker), pdf.text.replace(/\s+/g, ' ').slice(0, 160));
        }
        info(`PDF text: ${pdf.text.replace(/\s+/g, ' ').slice(0, 300)}`);
      } catch (error) {
        check('valid: downloaded PDF re-opens and extracts text', false, String(error));
      }
      await page.screenshot({ path: path.join(OUT, 'desktop-result.png'), fullPage: true });

      // Download-options menu.
      const chevron = page.getByRole('button', { name: 'Download options for memo.pdf' });
      check('result: download-options control present', await chevron.isVisible());
      if (await chevron.isVisible()) {
        await chevron.click();
        const menu = page.locator('[data-compress-download-menu]');
        check('result: download-options menu opens', await menu.isVisible());
        check('result: menu offers Download PDF', await menu.getByRole('menuitem', { name: /Download PDF/ }).isVisible());
        check('result: menu offers Print', await menu.getByRole('menuitem', { name: /Print/ }).isVisible());
        await chevron.click();
        check('result: download-options menu closes', !(await menu.isVisible()));
      }

      // Export As menu (open/close only).
      const exportAs = page.getByRole('button', { name: 'Export As', exact: true });
      check('result: Export As control present', (await exportAs.count()) > 0);
      if (await exportAs.count()) {
        await exportAs.click();
        const exportMenu = page.locator('[data-compress-export-menu]');
        check('result: Export As menu opens', await exportMenu.isVisible());
        await exportAs.click();
        check('result: Export As menu closes', !(await exportMenu.isVisible()));
      }
      check('result: Print control present', (await page.getByRole('button', { name: 'Print result memo.pdf' }).count()) > 0);

      // Delete result acts like Start over.
      await page.getByRole('button', { name: 'Delete result' }).click();
      check('result: Delete result hides the result', !(await page.locator('[data-results]').isVisible()));
      check('result: Delete result hides the workspace', !(await workspace(page).isVisible()));
      check('result: Delete result status message', (await page.locator('[data-status]').first().innerText()).includes('Cleared'), await page.locator('[data-status]').first().innerText());

      // Second conversion (engine warm) to exercise the visible Start over button.
      await choose(page, 'memo.rtf', memo, 'text/rtf');
      await workspace(page).waitFor({ state: 'visible', timeout: 30_000 });
      await runButton(page).click();
      const outcome2 = await waitForOutcome(page, 300_000);
      check('valid(2): warm conversion produces a download link', outcome2.kind === 'link', JSON.stringify(outcome2));
      if (outcome2.kind === 'link') {
        const startOver = page.getByRole('button', { name: 'Start over', exact: true });
        check('result: Start over control visible', await startOver.isVisible());
        await startOver.click();
        check('result: Start over hides result', !(await page.locator('[data-results]').isVisible()));
        check('result: Start over hides workspace', !(await workspace(page).isVisible()));
      }
    }
  }

  // --- pick-time refusals while no file is selected
  await choose(page, 'simple-3p.pdf', corpus('simple-3p.pdf'), 'application/pdf');
  const wrongType = (await groupError(page).innerText()).trim();
  check('control: wrong file type refused at pick time', /not a supported file type/i.test(wrongType), wrongType);
  check('control: wrong type does not open workspace', !(await workspace(page).isVisible()));

  await choose(page, 'zero-byte.rtf', Buffer.alloc(0), 'text/rtf');
  const emptyMsg = (await groupError(page).innerText()).trim();
  check('control: empty .rtf refused at pick time', /is empty/i.test(emptyMsg), emptyMsg);
  check('control: empty file does not open workspace', !(await workspace(page).isVisible()));

  // --- invalid corpus content fed as .rtf, replacing via Upload again
  await choose(page, 'memo.rtf', memo, 'text/rtf');
  await workspace(page).waitFor({ state: 'visible', timeout: 30_000 });

  for (const name of INVALID_FILES) {
    const fed = `${name.replace(/\.[^.]+$/, '')}.rtf`;
    await uploadAgain(page, fed, corpus(name));
    const immediate = (await groupError(page).innerText()).trim();
    if (immediate) {
      check(`invalid ${name} as ${fed}: refused with a message`, immediate.length > 0, immediate);
      check(`invalid ${name} as ${fed}: no download offered`, (await downloadLink(page).count()) === 0);
      continue;
    }
    await runButton(page).click();
    const bad = await waitForOutcome(page, 180_000);
    const group = (await groupError(page).innerText()).trim();
    check(`invalid ${name} as ${fed}: rejected (error shown, no download)`, bad.kind === 'error' && (await downloadLink(page).count()) === 0, `${JSON.stringify(bad)} group=${group}`);
    check(`invalid ${name} as ${fed}: run re-enabled after failure`, await runButton(page).isEnabled());
    if (name === 'rich.html') await page.screenshot({ path: path.join(OUT, 'desktop-invalid-rich-html.png'), fullPage: true });
  }

  await overflow(page, 'workspace desktop after invalid inputs', 'desktop-landing-after.png');
  await collectBrowserLogs(log, 'desktop');
  await context.close();
}

// ---------------------------------------------------------------- app route
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const log = instrument(page);
  await page.goto(`${BASE}/app/rtf-to-pdf/`, { waitUntil: 'domcontentloaded' });
  await waitEnabled(page, '[data-choose]');
  check('app: Choose RTF control present', await page.getByRole('button', { name: 'Choose RTF', exact: true }).isVisible());
  check('app: run control not offered before a file is chosen', !(await runButton(page).isVisible()));
  await overflow(page, 'app desktop 1440x1000', 'desktop-app.png');
  await choose(page, 'not-a-pdf.rtf', corpus('not-a-pdf.pdf'), 'text/rtf');
  await workspace(page).waitFor({ state: 'visible', timeout: 30_000 });
  await runButton(page).click();
  const bad = await waitForOutcome(page, 120_000);
  check('app: invalid rtf rejected with a message', bad.kind === 'error', JSON.stringify(bad));
  check('app: no download after invalid rtf', (await downloadLink(page).count()) === 0);
  await collectBrowserLogs(log, 'app');
  await context.close();
}

// ---------------------------------------------------------------- mobile
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  const page = await context.newPage();
  const log = instrument(page);
  await page.goto(`${BASE}/pdf-tools/rtf-to-pdf/`, { waitUntil: 'domcontentloaded' });
  await waitEnabled(page, '[data-choose]');
  check('mobile: Choose RTF control visible', await page.getByRole('button', { name: 'Choose RTF', exact: true }).isVisible());
  await overflow(page, 'landing mobile 390x844', 'mobile-landing.png');
  await choose(page, 'rich.rtf', corpus('rich.html'), 'text/rtf');
  await workspace(page).waitFor({ state: 'visible', timeout: 30_000 });
  await overflow(page, 'workspace mobile after selection', 'mobile-workspace-selected.png');
  await runButton(page).click();
  const bad = await waitForOutcome(page, 120_000);
  check('mobile: invalid rtf rejected with a message', bad.kind === 'error', JSON.stringify(bad));
  await overflow(page, 'workspace mobile after error', 'mobile-invalid-error.png');
  await collectBrowserLogs(log, 'mobile');

  await page.goto(`${BASE}/app/rtf-to-pdf/`, { waitUntil: 'domcontentloaded' });
  await waitEnabled(page, '[data-choose]');
  await overflow(page, 'app mobile 390x844', 'mobile-app.png');
  await collectBrowserLogs(log, 'mobile-app');
  await context.close();
}

await browser.close();

const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ failed, all: results }, null, 2));
console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} checks passed, ${failed.length} failed [${stamp()}]`);
for (const f of failed) console.log(`FAILED: ${f.name} :: ${f.detail}`);
process.exitCode = failed.length ? 1 : 0;
