// Throwaway Playwright audit for the zip-to-pdf tool.
// Usage: node .scratch/pdf-audit/zip-to-pdf/audit.mjs fast|slow
// Runs against the shared dev server; downloads are saved and re-opened with pdfjs.
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4361';
const ROOT = path.resolve('.scratch/pdf-audit/zip-to-pdf');
const FIX = path.join(ROOT, 'fixtures');
const OFFICE = path.resolve('tests/fixtures/office');
const CORPUS = path.resolve('.scratch/pdf-edge-corpus/files');
const DOWNLOADS = path.join(ROOT, 'downloads');
const GROUP = process.argv[2] ?? 'fast';

const results = [];
const problems = [];

function record(name, ok, detail) {
  const entry = { name, ok, ...detail };
  results.push(entry);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} :: ${JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) problems.push(entry);
}

function watch(page) {
  const bucket = { console: [], pageerror: [], requestfailed: [] };
  page.on('console', (message) => {
    if (message.type() === 'error') bucket.console.push(message.text());
  });
  page.on('pageerror', (error) => bucket.pageerror.push(String(error)));
  page.on('requestfailed', (request) => {
    bucket.requestfailed.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText}`);
  });
  return bucket;
}

function sliceEvents(bucket, from) {
  return {
    console: bucket.console.slice(from.console),
    pageerror: bucket.pageerror.slice(from.pageerror),
    requestfailed: bucket.requestfailed.slice(from.requestfailed),
  };
}

function eventMark(bucket) {
  return { console: bucket.console.length, pageerror: bucket.pageerror.length, requestfailed: bucket.requestfailed.length };
}

function cleanEvents(events) {
  // Navigation aborts are not user-facing failures; keep everything else.
  const failed = events.requestfailed.filter((line) => !/net::ERR_ABORTED/.test(line));
  return { console: events.console, pageerror: events.pageerror, requestfailed: failed };
}

async function waitOutcome(page, timeout = 30_000) {
  await page.waitForFunction(() => {
    const form = document.querySelector('form[data-browser-tool]');
    if (form?.getAttribute('aria-busy') === 'true') return false;
    const workspace = document.querySelector('[data-generic-workspace]');
    const links = workspace?.querySelectorAll('[data-result-list] a[download]').length ?? 0;
    const error = (workspace?.querySelector('[data-error]')?.textContent ?? '').trim();
    const groupError = [...document.querySelectorAll('[data-group-error]')]
      .map((el) => el.textContent?.trim() ?? '').join('').trim();
    return links > 0 || error.length > 0 || groupError.length > 0;
  }, null, { timeout, polling: 250 });
}

async function readError(page) {
  return page.evaluate(() => {
    const parts = [];
    for (const el of document.querySelectorAll('[data-generic-workspace] [data-error], [data-group-error]')) {
      const text = el.textContent?.trim();
      if (text) parts.push(text);
    }
    return parts.join(' | ');
  });
}

async function readWarnings(page) {
  return page.evaluate(() => [...document.querySelectorAll('[data-result-list] .result-notice')]
    .map((el) => el.textContent?.trim() ?? ''));
}

async function resultFilenames(page) {
  return page.evaluate(() => [...document.querySelectorAll('[data-result-list] a[download]')]
    .map((anchor) => anchor.getAttribute('download')));
}

async function convert(page, timeout = 30_000) {
  const button = page.locator('form[data-browser-tool] [data-run]').first();
  if (!(await button.isVisible())) return { clicked: false, visible: false };
  if (!(await button.isEnabled())) return { clicked: false, visible: true };
  await button.click();
  await waitOutcome(page, timeout);
  return { clicked: true, visible: true };
}

async function downloadEach(page, dir) {
  await mkdir(dir, { recursive: true });
  const output = [];
  const links = page.locator('[data-result-list] a[download]');
  const count = await links.count();
  for (let index = 0; index < count; index += 1) {
    const link = links.nth(index);
    const name = await link.getAttribute('download');
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const file = path.join(dir, name);
    await download.saveAs(file);
    output.push({ name, suggested: download.suggestedFilename(), path: file });
  }
  return output;
}

async function downloadBundle(page, dir) {
  await mkdir(dir, { recursive: true });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.result-zip button').first().click(),
  ]);
  const file = path.join(dir, download.suggestedFilename());
  await download.saveAs(file);
  return { name: download.suggestedFilename(), path: file };
}

async function pdfInfo(file) {
  const data = new Uint8Array(await readFile(file));
  const task = getDocument({ data, useSystemFonts: true });
  const pdf = await task.promise;
  const pages = [];
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const page = await pdf.getPage(index);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    pages.push({
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
      text: content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '),
    });
  }
  const numPages = pdf.numPages;
  await task.destroy().catch(() => {});
  return { numPages, pages };
}

async function layoutCheck(page, name) {
  const metrics = await page.evaluate(() => {
    const innerWidth = window.innerWidth;
    const offenders = [];
    for (const element of document.querySelectorAll('body *')) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 1 && rect.right > innerWidth + 1 && getComputedStyle(element).position !== 'fixed') {
        offenders.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 70)} right=${Math.round(rect.right)}`);
        if (offenders.length >= 10) break;
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      bodyScrollWidth: document.body.scrollWidth,
      offenders,
    };
  });
  await page.screenshot({ path: path.join(ROOT, `${name}.png`), fullPage: true });
  return { ok: metrics.scrollWidth <= metrics.innerWidth, ...metrics };
}

async function openPage(context, url) {
  const page = await context.newPage();
  const events = watch(page);
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  return { page, events };
}

async function gotoRoute(page, url) {
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
}

// ---------------------------------------------------------------------------
// FAST group: layout, invalid inputs, guards, controls, text/image conversions
// ---------------------------------------------------------------------------
async function fastAudit(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const { page, events } = await openPage(context, '/pdf-tools/zip-to-pdf/');

  // --- landing page controls + layout ---
  const input = page.locator('input[type=file]');
  const convertButton = page.locator('form[data-browser-tool] [data-run]').first();
  const chooseButton = page.getByRole('button', { name: /Choose ZIP/ }).first();
  record('controls-initial-state', (await chooseButton.isVisible()) && (await chooseButton.isEnabled()), {
    convertEnabled: await convertButton.isEnabled(),
    chooseVisible: await chooseButton.isVisible(),
    chooseEnabled: await chooseButton.isEnabled(),
  });
  if (await convertButton.isVisible()) {
    await convertButton.click();
    const error = await readError(page);
    record('empty-submit', error.length > 0, { error });
  } else {
    record('empty-submit', true, { note: 'convert button is only revealed after a file is selected' });
  }

  // Layout checks for both routes and viewports.
  for (const [route, label] of [['/pdf-tools/zip-to-pdf/', 'landing'], ['/app/zip-to-pdf/', 'app']]) {
    for (const [width, height, size] of [[1440, 1000, '1440x1000'], [390, 844, '390x844']]) {
      await page.setViewportSize({ width, height });
      await gotoRoute(page, route);
      await page.waitForTimeout(400);
      const check = await layoutCheck(page, `${label}-${size}`);
      record(`layout-${label}-${size}`, check.ok, check);
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

  // --- invalid inputs: corpus bytes under their real name and renamed .zip ---
  await gotoRoute(page, '/app/zip-to-pdf/');
  const invalidCases = [
    ['simple-3p.pdf', path.join(CORPUS, 'simple-3p.pdf')],
    ['corrupt.pdf', path.join(CORPUS, 'corrupt.pdf')],
    ['zero-byte.pdf', path.join(CORPUS, 'zero-byte.pdf')],
    ['protected.pdf', path.join(CORPUS, 'protected.pdf')],
    ['truncated.zip', path.join(FIX, 'truncated.zip')],
    ['simple-3p.pdf renamed to .zip', path.join(CORPUS, 'simple-3p.pdf'), 'simple-3p.zip'],
    ['corrupt.pdf renamed to .zip', path.join(CORPUS, 'corrupt.pdf'), 'corrupt.zip'],
    ['protected.pdf renamed to .zip', path.join(CORPUS, 'protected.pdf'), 'protected.zip'],
    ['zero-byte.pdf renamed to .zip', path.join(CORPUS, 'zero-byte.pdf'), 'zero-byte.zip'],
  ];
  for (const [label, file, rename] of invalidCases) {
    const mark = eventMark(events);
    const payload = rename
      ? { name: rename, mimeType: 'application/zip', buffer: await readFile(file) }
      : file;
    await input.setInputFiles(payload);
    const converted = await convert(page, 20_000);
    const error = await readError(page);
    const links = await resultFilenames(page);
    const caseEvents = cleanEvents(sliceEvents(events, mark));
    const ok = links.length === 0 && error.length > 0;
    record(`invalid-${label.replaceAll(/[^a-z0-9]+/gi, '-')}`, ok, {
      error, links, converted, ...caseEvents,
    });
    await page.screenshot({ path: path.join(ROOT, `invalid-${label.replaceAll(/[^a-z0-9]+/gi, '-')}.png`) });
  }

  // --- guard cases ---
  const guardCases = [
    ['empty.zip', path.join(FIX, 'empty.zip'), /read as a ZIP archive|could not be read/],
    ['hundred.zip (100 entries)', path.join(FIX, 'hundred.zip'), /more than 20 files/],
    ['oversize.zip (11 MB entry)', path.join(FIX, 'oversize.zip'), /size guard|10 MB/],
    ['dirs-only.zip', path.join(FIX, 'dirs-only.zip'), /read as a ZIP archive|could not be read/],
  ];
  for (const [label, file, pattern] of guardCases) {
    const mark = eventMark(events);
    await input.setInputFiles(file);
    await convert(page, 60_000);
    const error = await readError(page);
    const links = await resultFilenames(page);
    const caseEvents = cleanEvents(sliceEvents(events, mark));
    record(`guard-${label.replaceAll(/[^a-z0-9]+/gi, '-')}`, links.length === 0 && pattern.test(error), {
      error, links, ...caseEvents,
    });
    await page.screenshot({ path: path.join(ROOT, `guard-${label.replaceAll(/[^a-z0-9]+/gi, '-')}.png`) });
  }

  // --- controls flow on a fast (text-only) archive ---
  {
    const mark = eventMark(events);
    const dir = path.join(DOWNLOADS, 'duplicates');
    await rm(dir, { recursive: true, force: true });
    await input.setInputFiles(path.join(FIX, 'duplicates.zip'));
    const clearButton = page.getByRole('button', { name: /Clear/i }).first();
    const convertReady = await convertButton.isEnabled();
    await clearButton.click();
    const afterClear = {
      convertEnabled: await convertButton.isEnabled(),
      selectionHidden: await page.locator('[data-selection]').first().isHidden(),
      entries: await page.locator('[data-files] li').count(),
    };
    await input.setInputFiles(path.join(FIX, 'duplicates.zip'));
    await convertButton.click();
    await waitOutcome(page, 60_000);
    const names = await resultFilenames(page);
    const downloads = await downloadEach(page, dir);
    const pdfs = {};
    for (const item of downloads) {
      const info = await pdfInfo(item.path);
      pdfs[item.name] = { numPages: info.numPages, text: info.pages.map((p) => p.text).join(' ').slice(0, 200) };
    }
    const bundle = await downloadBundle(page, dir);
    const bundleBytes = await readFile(bundle.path);
    const bundleOk = bundleBytes.subarray(0, 2).toString() === 'PK'
      && names.every((name) => bundleBytes.includes(Buffer.from(name)));
    await page.locator('.result-reset button').first().click();
    const afterStartOver = {
      resultsHidden: await page.locator('[data-results]').first().isHidden(),
      convertEnabled: await convertButton.isEnabled(),
      links: await resultFilenames(page),
    };
    const caseEvents = cleanEvents(sliceEvents(events, mark));
    record('controls-flow-duplicates', convertReady && afterClear.selectionHidden
      && afterClear.entries === 0
      && names.join(',') === 'same.pdf,same-2.pdf,SAME-3.pdf'
      && pdfs['same.pdf']?.text.includes('first same')
      && pdfs['same-2.pdf']?.text.includes('second same')
      && pdfs['SAME-3.pdf']?.text.includes('third same')
      && bundleOk && afterStartOver.resultsHidden && afterStartOver.links.length === 0
      && caseEvents.console.length === 0 && caseEvents.pageerror.length === 0,
    {
      convertReady, afterClear, names, pdfs, bundle: { name: bundle.name, bundleOk }, afterStartOver, ...caseEvents,
    });
    await page.screenshot({ path: path.join(ROOT, 'controls-flow-duplicates.png') });
  }

  // --- drag and drop ---
  {
    const mark = eventMark(events);
    const bytes = (await readFile(path.join(FIX, 'images.zip'))).toString('base64');
    await page.evaluate(async ({ bytes }) => {
      const binary = atob(bytes);
      const data = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) data[index] = binary.charCodeAt(index);
      const file = new File([data], 'images.zip', { type: 'application/zip' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const zone = document.querySelector('[data-drop-zone]');
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, { bytes });
    const selected = await page.evaluate(() => [...document.querySelectorAll('[data-files] li')].map((li) => li.textContent));
    await convert(page, 120_000);
    const names = await resultFilenames(page);
    const caseEvents = cleanEvents(sliceEvents(events, mark));
    record('drop-zone-images', selected.length === 1 && names.length === 3
      && caseEvents.console.length === 0 && caseEvents.pageerror.length === 0,
    { selected, names, ...caseEvents });
    await page.screenshot({ path: path.join(ROOT, 'drop-zone-images.png') });
  }

  await context.close();
  return events;
}

// ---------------------------------------------------------------------------
// SLOW group: LibreOffice-backed conversions, one page session (engine reuse)
// ---------------------------------------------------------------------------
async function slowAudit(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const { page, events } = await openPage(context, '/app/zip-to-pdf/');
  const input = page.locator('input[type=file]');

  const cases = [
    {
      zip: path.join(OFFICE, 'mixed.zip'), label: 'mixed',
      expectNames: ['memo.pdf', 'budget.pdf', 'readme.pdf'],
      checks: (pdfs) => /Scribbleminds RTF Memo/.test(pdfs['memo.pdf']?.text)
        && /plain text readme/.test(pdfs['readme.pdf']?.text)
        && pdfs['budget.pdf']?.numPages >= 1,
    },
    {
      zip: path.join(OFFICE, 'pages-hwp.zip'), label: 'pages-hwp',
      expectNames: ['memo.pdf'],
      warningsInclude: ['draft.pages', 'report.hwp'],
      checks: (pdfs) => /Scribbleminds RTF Memo/.test(pdfs['memo.pdf']?.text),
    },
    {
      zip: path.join(FIX, 'nested.zip'), label: 'nested',
      expectNames: ['memo.pdf', 'notes.pdf', 'deep.pdf', 'photo.pdf'],
      checks: (pdfs) => /Nested folder note/.test(pdfs['notes.pdf']?.text)
        && /Deep text file/.test(pdfs['deep.pdf']?.text)
        && pdfs['photo.pdf']?.numPages >= 1,
    },
    {
      zip: path.join(FIX, 'images.zip'), label: 'images',
      expectNames: ['photo.pdf', 'photo-2.pdf', 'caption.pdf'],
      checks: (pdfs) => /Caption for the images/.test(pdfs['caption.pdf']?.text)
        && pdfs['photo.pdf']?.numPages >= 1 && pdfs['photo-2.pdf']?.numPages >= 1,
    },
    {
      zip: path.join(FIX, 'unicode.zip'), label: 'unicode',
      expectCount: 4,
      checks: (pdfs) => Object.keys(pdfs).length === 4
        && /Unicode file content/.test(pdfs['café résumé.pdf']?.text ?? '')
        && /Scribbleminds RTF Memo/.test(pdfs['ノート.pdf']?.text ?? ''),
    },
    {
      zip: path.join(FIX, 'corrupt-inner.zip'), label: 'corrupt-inner',
      expectNames: ['good.pdf'],
      warningsInclude: ['broken.png', 'broken.docx', 'corrupt.pdf'],
      checks: (pdfs) => /Good text survives/.test(pdfs['good.pdf']?.text),
    },
    {
      zip: path.join(FIX, 'mac-metadata.zip'), label: 'mac-metadata',
      expectNames: ['memo.pdf'],
      checks: (pdfs) => /Scribbleminds RTF Memo/.test(pdfs['memo.pdf']?.text),
    },
    {
      zip: path.join(FIX, 'nested-zip.zip'), label: 'nested-zip',
      expectNames: ['note.pdf'],
      warningsInclude: ['inside.zip'],
      checks: (pdfs) => /plain text beside nested archive/.test(pdfs['note.pdf']?.text),
    },
  ];

  for (const item of cases) {
    const mark = eventMark(events);
    const dir = path.join(DOWNLOADS, `slow-${item.label}`);
    await rm(dir, { recursive: true, force: true });
    let detail = {};
    try {
      await input.setInputFiles(item.zip);
      await convert(page, 300_000);
      const names = await resultFilenames(page);
      const warnings = await readWarnings(page);
      const error = await readError(page);
      const downloads = names.length ? await downloadEach(page, dir) : [];
      const pdfs = {};
      for (const download of downloads) {
        const info = await pdfInfo(download.path);
        pdfs[download.name] = {
          numPages: info.numPages,
          text: info.pages.map((p) => p.text).join(' ').slice(0, 300),
        };
      }
      const namesOk = item.expectNames
        ? item.expectNames.every((name) => names.includes(name)) && names.length === item.expectNames.length
        : names.length === item.expectCount;
      const warningsOk = item.warningsInclude
        ? item.warningsInclude.every((needle) => warnings.join(' ').includes(needle))
        : warnings.length === 0;
      const contentOk = item.checks ? item.checks(pdfs) : true;
      const caseEvents = cleanEvents(sliceEvents(events, mark));
      detail = { names, warnings, error, pdfs, namesOk, warningsOk, contentOk, ...caseEvents };
      record(`slow-${item.label}`, namesOk && warningsOk && contentOk && error === ''
        && caseEvents.console.length === 0 && caseEvents.pageerror.length === 0, detail);
    } catch (failure) {
      const caseEvents = cleanEvents(sliceEvents(events, mark));
      record(`slow-${item.label}`, false, { thrown: String(failure), ...detail, ...caseEvents });
    }
    await page.screenshot({ path: path.join(ROOT, `slow-${item.label}.png`), fullPage: true });
    // Return to a clean state for the next archive without reloading (engine cache).
    const startOver = page.locator('.result-reset button').first();
    if (await startOver.isVisible().catch(() => false)) await startOver.click();
  }

  await context.close();
  return events;
}

// ---------------------------------------------------------------------------
// EXTRA group: toolbar controls and layout in the results state
// ---------------------------------------------------------------------------
async function extraAudit(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const { page, events } = await openPage(context, '/pdf-tools/zip-to-pdf/');
  const input = page.locator('input[type=file]');

  // Convert on the landing route and check the results layout at both sizes.
  const mark = eventMark(events);
  await input.setInputFiles(path.join(FIX, 'duplicates.zip'));
  await page.locator('form[data-browser-tool] [data-run]').first().click();
  await waitOutcome(page, 60_000);
  const names = await resultFilenames(page);
  const desktop = await layoutCheck(page, 'results-desktop-1440x1000');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const mobile = await layoutCheck(page, 'results-mobile-390x844');
  const caseEvents = cleanEvents(sliceEvents(events, mark));
  record('landing-results-layout', names.length === 3 && desktop.ok && mobile.ok
    && caseEvents.console.length === 0 && caseEvents.pageerror.length === 0,
  { names, desktop: { ok: desktop.ok, sw: desktop.scrollWidth, iw: desktop.innerWidth, offenders: desktop.offenders },
    mobile: { ok: mobile.ok, sw: mobile.scrollWidth, iw: mobile.innerWidth, offenders: mobile.offenders }, ...caseEvents });

  // "Upload again" in the workspace toolbar re-opens the picker and replaces the file.
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mark2 = eventMark(events);
  await page.locator('[data-upload-again]').first().click({ trial: true }).catch(() => {});
  const chooserPromise = page.waitForEvent('filechooser', { timeout: 10_000 });
  await page.locator('[data-upload-again]').first().click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path.join(FIX, 'images.zip'));
  const selected = await page.evaluate(() => [...document.querySelectorAll('[data-files] li')].map((li) => li.textContent));
  const resultsAfterReplace = await page.locator('[data-result-list] a[download]').count();
  const caseEvents2 = cleanEvents(sliceEvents(events, mark2));
  record('upload-again-replaces-file', selected.length === 1 && selected[0].includes('images.zip') && resultsAfterReplace === 0
    && caseEvents2.console.length === 0 && caseEvents2.pageerror.length === 0,
  { selected, resultsAfterReplace, ...caseEvents2 });

  await context.close();
  return events;
}

// ---------------------------------------------------------------------------
// BOUNDS group: archive guards at their edges
// ---------------------------------------------------------------------------
async function boundsAudit(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const { page, events } = await openPage(context, '/app/zip-to-pdf/');
  const input = page.locator('input[type=file]');

  const cases = [
    ['encrypted', path.join(FIX, 'encrypted.zip'), (outcome) => /password-protected/i.test(outcome.error) && outcome.links.length === 0],
    ['bzip2-compression', path.join(FIX, 'bzip2.zip'), (outcome) => outcome.error.length > 0 && outcome.links.length === 0],
    ['archive-over-10MB', path.join(FIX, 'big-archive.zip'), (outcome) => /10 MB/i.test(outcome.error) && outcome.links.length === 0],
    ['exactly-20-flat', path.join(FIX, 'twenty-flat.zip'), (outcome) => outcome.links.length === 20],
    ['20-docs-in-folders', path.join(FIX, 'twenty-in-folders.zip'), (outcome) => outcome.links.length === 20],
    ['20-docs-in-folders-no-dir-entries', path.join(FIX, 'twenty-in-folders-nodirs.zip'), (outcome) => outcome.links.length === 20],
  ];
  for (const [label, file, check] of cases) {
    // Fresh page per case so a rejected selection cannot leave a previous file active.
    await page.reload({ waitUntil: 'domcontentloaded' });
    const mark = eventMark(events);
    await input.setInputFiles(file);
    await convert(page, 120_000);
    const outcome = { error: await readError(page), links: await resultFilenames(page) };
    const caseEvents = cleanEvents(sliceEvents(events, mark));
    record(`bounds-${label}`, check(outcome) && caseEvents.pageerror.length === 0, {
      ...outcome, linksCount: outcome.links.length, first: outcome.links.slice(0, 3), ...caseEvents,
    });
    await page.screenshot({ path: path.join(ROOT, `bounds-${label}.png`), fullPage: true });
    const startOver = page.locator('.result-reset button').first();
    if (await startOver.isVisible().catch(() => false)) await startOver.click();
  }

  await context.close();
  return events;
}

async function main() {
  await rm(path.join(DOWNLOADS, GROUP), { recursive: true, force: true });
  await mkdir(ROOT, { recursive: true });
  const browser = await chromium.launch();
  try {
    if (GROUP === 'slow') await slowAudit(browser);
    else if (GROUP === 'extra') await extraAudit(browser);
    else if (GROUP === 'bounds') await boundsAudit(browser);
    else await fastAudit(browser);
  } finally {
    await browser.close();
    const summary = {
      group: GROUP,
      ranAt: new Date().toISOString(),
      base: BASE,
      total: results.length,
      passed: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok).length,
      results,
    };
    await writeFile(path.join(ROOT, `results-${GROUP}.json`), JSON.stringify(summary, null, 2));
    console.log(`\n${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
    if (problems.length) {
      console.log('PROBLEMS:');
      for (const problem of problems) console.log(`- ${problem.name}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
