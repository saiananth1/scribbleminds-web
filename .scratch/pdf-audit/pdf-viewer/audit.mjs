// One-tool audit: pdf-viewer (/pdf-tools/pdf-viewer/ and /app/pdf-viewer/).
// Usage: node .scratch/pdf-audit/pdf-viewer/audit.mjs [phase]
// Phases: corpus | deep | print | invalid | layout | all
import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const corpus = path.join(repo, '.scratch/pdf-edge-corpus/files');
const shots = path.join(here, 'shots');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4361';
const ROUTES = { app: '/app/pdf-viewer/', landing: '/pdf-tools/pdf-viewer/' };
const DESKTOP = { width: 1440, height: 1000 };
const MOBILE = { width: 390, height: 844 };

const results = { corpus: {}, deep: {}, print: {}, invalid: {}, layout: {} };
const bugs = [];

function bug(title, extra) {
  bugs.push({ title, ...extra });
}

function wire(page, bucket) {
  bucket.console = [];
  bucket.pageerrors = [];
  bucket.requestfailed = [];
  bucket.badresponses = [];
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) bucket.console.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => bucket.pageerrors.push(String(err)));
  page.on('requestfailed', (req) => bucket.requestfailed.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('favicon')) bucket.badresponses.push(`${res.status()} ${res.url()}`);
  });
}

function telemetryProblems(bucket) {
  const consoleErrors = bucket.console.filter((line) => line.startsWith('error:'));
  return {
    consoleErrors,
    consoleWarnings: bucket.console.filter((line) => line.startsWith('warning:')),
    pageerrors: bucket.pageerrors,
    requestfailed: bucket.requestfailed,
    badresponses: bucket.badresponses,
  };
}

async function waitOutcome(page, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const state = await page.evaluate(() => {
      const err = document.querySelector('[data-error]');
      const controls = document.querySelector('[data-controls]');
      return {
        error: err?.textContent?.trim() || '',
        controls: Boolean(controls && !controls.hidden),
      };
    });
    if (state.error || state.controls) return { ...state, ms: Date.now() - start };
    await page.waitForTimeout(100);
  }
  return { error: '', controls: false, ms: timeout, timeout: true };
}

async function waitFirstCanvas(page, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const count = await page.locator('[data-stage] canvas').count();
    if (count > 0) return { count, ms: Date.now() - start };
    await page.waitForTimeout(200);
  }
  return { count: 0, ms: timeout, timeout: true };
}

async function snapshot(page, file) {
  if (!existsSync(shots)) await mkdir(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, file), fullPage: false });
}

async function openFile(page, filePath) {
  await page.locator('input[type=file]').first().setInputFiles(filePath);
}

async function loadFixture(page, route, fixture) {
  const bucket = {};
  wire(page, bucket);
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  const t0 = Date.now();
  await openFile(page, path.join(corpus, fixture));
  const outcome = await waitOutcome(page);
  const first = outcome.controls ? await waitFirstCanvas(page) : { count: 0, ms: 0 };
  const detail = await page.evaluate(() => {
    const q = (sel) => document.querySelector(sel);
    const info = q('[data-viewer-info]');
    const text = (sel) => q(sel)?.textContent?.trim() ?? '';
    const stage = q('[data-stage]');
    return {
      error: text('[data-error]'),
      status: text('[data-status]'),
      previewStatus: text('[data-preview-status]'),
      controlsVisible: Boolean(q('[data-controls]') && !q('[data-controls]').hidden),
      infoHidden: info ? info.hidden : null,
      infoFile: text('[data-viewer-file]'),
      infoPages: text('[data-viewer-pages]'),
      infoSize: text('[data-viewer-size]'),
      infoDims: text('[data-viewer-dims]'),
      sheets: stage ? stage.querySelectorAll('[data-page-index]').length : 0,
      zoom: text('[data-zoom]'),
      currentSheet: q('[data-stage] [data-sheet]')?.getAttribute('data-page-index') ?? null,
      thumbCount: q('[data-list]')?.children.length ?? 0,
      stageClient: stage ? { w: stage.clientWidth, h: stage.clientHeight, sw: stage.scrollWidth, sh: stage.scrollHeight } : null,
    };
  });
  const telemetry = telemetryProblems(bucket);
  return {
    fixture,
    route,
    elapsed: Date.now() - t0,
    outcome,
    firstCanvas: first,
    ...detail,
    ...telemetry,
  };
}

async function phaseCorpus(browser) {
  const fixtures = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
    'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
    'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf'];
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  for (const routeName of ['app', 'landing']) {
    for (const fixture of fixtures) {
      const key = `${routeName}:${fixture}`;
      try {
        const record = await loadFixture(page, ROUTES[routeName], fixture);
        results.corpus[key] = record;
      } catch (error) {
        results.corpus[key] = { fixture, route: routeName, thrown: String(error) };
      }
    }
  }
  await context.close();
}

async function deepOn(browser, viewport, fixture, options = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const bucket = {};
  wire(page, bucket);
  await page.addInitScript(() => {
    window.print = () => {
      const images = Array.from(document.querySelectorAll('[data-pdf-print-root] img'));
      document.body.dataset.printed = images.map((image) => `${image.naturalWidth}x${image.naturalHeight}`).join(',');
    };
  });
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await openFile(page, path.join(corpus, fixture));
  const outcome = await waitOutcome(page);
  if (!outcome.controls) {
    await context.close();
    return { fixture, outcome, accepted: false };
  }
  await waitFirstCanvas(page);
  const record = { fixture, accepted: true, steps: {} };
  const snap = async (step) => {
    const name = `${fixture.replace(/\.pdf$/, '')}-${viewport.width}-${step}.png`;
    await snapshot(page, name);
    return name;
  };

  // ---- info card
  record.steps.info = await page.evaluate(() => {
    const info = document.querySelector('[data-viewer-info]');
    const text = (sel) => document.querySelector(sel)?.textContent?.trim() ?? '';
    return {
      hidden: info?.hidden,
      file: text('[data-viewer-file]'),
      pages: text('[data-viewer-pages]'),
      size: text('[data-viewer-size]'),
      dims: text('[data-viewer-dims]'),
      sheets: document.querySelectorAll('[data-stage] [data-page-index]').length,
      status: text('[data-status]'),
    };
  });
  const expectedPages = Number(/·\s*(\d+)\s*page/.exec(record.steps.info.status)?.[1] ?? NaN);
  if (record.steps.info.hidden) bug(`Info card stays hidden after opening ${fixture}`, { fixture });
  if (!/^\d+ \/ \d+$/.test(record.steps.info.pages)) bug(`Info card pages not "n / total" for ${fixture}: "${record.steps.info.pages}"`, { fixture });
  if (!/^\d+(\.\d+)? (B|KB|MB)$/.test(record.steps.info.size)) bug(`Info card size missing for ${fixture}: "${record.steps.info.size}"`, { fixture });
  if (!/^\d+ × \d+ pt$/.test(record.steps.info.dims)) bug(`Info card page size missing for ${fixture}: "${record.steps.info.dims}"`, { fixture });
  if (record.steps.info.file !== fixture) bug(`Info card file name wrong for ${fixture}: "${record.steps.info.file}"`, { fixture });
  if (Number.isFinite(expectedPages) && record.steps.info.sheets !== expectedPages) bug(`Stage sheets (${record.steps.info.sheets}) != page count (${expectedPages}) for ${fixture}`, { fixture });

  // ---- navigation: page jump via thumbnails (if present)
  const thumbs = page.locator('[data-list] button[data-preview-page]');
  const thumbCount = await thumbs.count();
  record.steps.thumbs = { count: thumbCount };
  if (thumbCount > 1) {
    await thumbs.nth(1).click();
    await page.waitForTimeout(600);
    const afterJump = await page.evaluate(() => ({
      current: document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index'),
      pages: document.querySelector('[data-viewer-pages]')?.textContent?.trim(),
      zoom: document.querySelector('[data-zoom]')?.textContent?.trim(),
    }));
    record.steps.thumbs.afterJump = afterJump;
    if (afterJump.current !== '1') bug(`Thumbnail "Preview page 2" did not select sheet 1 in ${fixture} (current ${afterJump.current})`, { fixture });
    if (!/^2 \/ /.test(afterJump.pages ?? '')) bug(`Info card pages did not follow navigation in ${fixture}: "${afterJump.pages}"`, { fixture });

    // ---- navigation: keyboard scroll of the focused stage (window scroller)
    const stage = page.locator('[data-stage]');
    await stage.focus();
    await page.keyboard.press('End');
    await page.waitForTimeout(900);
    const afterScroll = await page.evaluate(() => ({
      current: document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index'),
      pages: document.querySelector('[data-viewer-pages]')?.textContent?.trim(),
      scrollY: Math.round(window.scrollY),
    }));
    record.steps.scroll = afterScroll;
    if (Number.isFinite(expectedPages) && afterScroll.current !== String(expectedPages - 1)) bug(`End key on the preview stage left current page at ${afterScroll.current} (expected ${expectedPages - 1}) in ${fixture}`, { fixture });
    await page.keyboard.press('Home');
    await page.waitForTimeout(500);
    await thumbs.nth(0).click();
  }

  // ---- zoom bounds and steps
  const zoomText = page.locator('[data-zoom]');
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
  const readZoom = async () => Number((await zoomText.textContent())?.replace('%', ''));
  const startZoom = await readZoom();
  let guard = 0;
  while (!(await zoomOut.isDisabled()) && guard < 30) {
    await zoomOut.click();
    await page.waitForTimeout(120);
    guard += 1;
  }
  const minZoom = await readZoom();
  const minDisabled = await zoomOut.isDisabled();
  guard = 0;
  while (!(await zoomIn.isDisabled()) && guard < 30) {
    await zoomIn.click();
    await page.waitForTimeout(160);
    guard += 1;
  }
  const maxZoom = await readZoom();
  const maxDisabled = await zoomIn.isDisabled();
  record.steps.zoom = { startZoom, minZoom, minDisabled, maxZoom, maxDisabled };
  if (minZoom !== 50 || !minDisabled) bug(`Zoom out does not stop at 50% in ${fixture} (got ${minZoom}%, disabled=${minDisabled})`, { fixture });
  if (maxZoom !== 500 || !maxDisabled) bug(`Zoom in does not stop at 500% in ${fixture} (got ${maxZoom}%, disabled=${maxDisabled})`, { fixture });

  // ---- panning at max zoom
  const pan = await page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    stage.scrollLeft = 400;
    stage.scrollTop = 300;
    return {
      clientW: stage.clientWidth, scrollW: stage.scrollWidth,
      clientH: stage.clientHeight, scrollH: stage.scrollHeight,
      left: stage.scrollLeft, top: stage.scrollTop,
    };
  });
  record.steps.pan = pan;
  if (!(pan.scrollW > pan.clientW) || pan.left <= 0) bug(`Stage does not pan horizontally at 500% in ${fixture} (scrollWidth ${pan.scrollW}, clientWidth ${pan.clientW}, scrollLeft ${pan.left})`, { fixture });
  await snapshot(page, `${fixture.replace(/\.pdf$/, '')}-${viewport.width}-zoom-500.png`);

  // ---- fit
  await page.getByRole('button', { name: 'Fit width' }).click();
  await page.waitForTimeout(700);
  const fit = await page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    const sheet = document.querySelector('[data-stage] [data-page-index]');
    return {
      zoom: document.querySelector('[data-zoom]')?.textContent?.trim(),
      sheetWidth: sheet ? Math.round(sheet.getBoundingClientRect().width) : null,
      stageWidth: stage.clientWidth,
    };
  });
  record.steps.fit = fit;
  const fitZoom = Number((fit.zoom ?? '').replace('%', ''));
  if (!(fitZoom >= 50 && fitZoom <= 500)) bug(`Fit width produced zoom outside 50-500 in ${fixture}: ${fit.zoom}`, { fixture });
  if (fit.sheetWidth && fit.sheetWidth > fit.stageWidth) bug(`Fit width leaves sheet (${fit.sheetWidth}px) wider than stage (${fit.stageWidth}px) in ${fixture}`, { fixture });

  // ---- download original
  if (options.download !== false) {
    const link = page.locator('[data-original]');
    const linkState = await link.evaluate((el) => ({ href: el.getAttribute('href'), download: el.getAttribute('download'), text: el.textContent.trim() }));
    record.steps.downloadLink = linkState;
    if (!linkState.href?.startsWith('blob:') || linkState.download !== fixture) {
      bug(`Download original link not wired for ${fixture}: ${JSON.stringify(linkState)}`, { fixture });
    } else {
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const saved = path.join(here, `download-${fixture}`);
      await download.saveAs(saved);
      const [original, copied] = await Promise.all([readFile(path.join(corpus, fixture)), readFile(saved)]);
      record.steps.download = { suggested: download.suggestedFilename(), bytes: copied.length, same: original.equals(copied) };
      if (!original.equals(copied)) bug(`Download original differs from source file for ${fixture}`, { fixture });
      if (download.suggestedFilename() !== fixture) bug(`Download original filename "${download.suggestedFilename()}" != "${fixture}"`, { fixture });
    }
  }

  // ---- print
  if (options.print !== false) {
    await page.locator('[data-run]').click();
    await page.waitForFunction(() => document.body.dataset.printed !== undefined || (document.querySelector('[data-error]')?.textContent?.trim() ?? '') !== '', null, { timeout: 120000 }).catch(() => {});
    const printState = await page.evaluate(() => ({
      printed: document.body.dataset.printed ?? null,
      error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
      status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
    }));
    record.steps.print = printState;
    if (printState.printed !== null) {
      const count = printState.printed ? printState.printed.split(',').length : 0;
      const expected = expectedPages;
      if (Number.isFinite(expected) && expected <= 30 && count !== expected) bug(`Print produced ${count} page images for ${fixture}, expected ${expected}`, { fixture });
      if (printState.printed.split(',').some((size) => !size || size.startsWith('0x') || /NaN/.test(size))) bug(`Print produced broken image dimensions for ${fixture}: ${printState.printed}`, { fixture });
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    }
  }

  const telemetry = telemetryProblems(bucket);
  record.telemetry = telemetry;
  if (telemetry.consoleErrors.length) bug(`Console errors while using ${fixture}: ${telemetry.consoleErrors.join(' | ')}`, { fixture });
  if (telemetry.pageerrors.length) bug(`Page errors while using ${fixture}: ${telemetry.pageerrors.join(' | ')}`, { fixture });
  if (telemetry.requestfailed.length) bug(`Failed requests while using ${fixture}: ${telemetry.requestfailed.join(' | ')}`, { fixture });
  if (telemetry.badresponses.length) bug(`HTTP >=400 responses while using ${fixture}: ${telemetry.badresponses.join(' | ')}`, { fixture });
  await context.close();
  return record;
}

async function phaseDeep(browser) {
  const desktopFixtures = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
    'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
    'blank-mixed.pdf', 'sixty-pages.pdf'];
  for (const fixture of desktopFixtures) {
    results.deep[`desktop:${fixture}`] = await deepOn(browser, DESKTOP, fixture, {
      print: ['simple-3p.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf'].includes(fixture),
      download: ['simple-3p.pdf', 'rotated.pdf', 'mixed-sizes.pdf'].includes(fixture),
    });
  }
  // Mobile subset: one-page, mixed sizes, sixty pages (heavy state), simple.
  for (const fixture of ['simple-3p.pdf', 'mixed-sizes.pdf', 'sixty-pages.pdf']) {
    results.deep[`mobile:${fixture}`] = await deepOn(browser, MOBILE, fixture, { print: false, download: false });
  }
}

async function phaseInvalid(browser) {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  const bucket = {};
  wire(page, bucket);
  const cases = [
    { name: 'zero-byte.pdf', file: 'zero-byte.pdf' },
    { name: 'not-a-pdf.pdf', file: 'not-a-pdf.pdf' },
    { name: 'corrupt.pdf', file: 'corrupt.pdf' },
    { name: 'protected.pdf', file: 'protected.pdf' },
    { name: 'non-pdf extension', file: 'rich.html' },
    { name: 'empty csv', file: 'empty.csv' },
  ];
  for (const item of cases) {
    await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[type=file]', { state: 'attached' });
    await openFile(page, path.join(corpus, item.file));
    const outcome = await waitOutcome(page, 20000);
    const state = await page.evaluate(() => ({
      error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
      status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
      controls: Boolean(document.querySelector('[data-controls]') && !document.querySelector('[data-controls]').hidden),
      canvas: document.querySelectorAll('[data-stage] canvas').length,
    }));
    results.invalid[item.name] = { ...outcome, ...state };
    await snapshot(page, `invalid-${item.name.replace(/[^\w]+/g, '-')}.png`);
  }
  // Multiple PDFs dropped in the single-file viewer (the picker is single-file).
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  const two = await Promise.all([readFile(path.join(corpus, 'simple-3p.pdf')), readFile(path.join(corpus, 'one-page.pdf'))]);
  await page.evaluate(async (payloads) => {
    const data = new DataTransfer();
    for (const [name, base64] of payloads) {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      data.items.add(new File([bytes], name, { type: 'application/pdf' }));
    }
    const drop = document.querySelector('[data-drop]');
    drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }));
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  }, [['simple-3p.pdf', two[0].toString('base64')], ['one-page.pdf', two[1].toString('base64')]]);
  const multi = await waitOutcome(page, 20000);
  results.invalid['two PDFs'] = { ...multi, ...(await page.evaluate(() => ({ error: document.querySelector('[data-error]')?.textContent?.trim() ?? '' }))) };
  await snapshot(page, 'invalid-two-pdfs.png');
  const telemetry = telemetryProblems(bucket);
  results.invalid.telemetry = telemetry;
  await context.close();
}

async function phaseLayout(browser) {
  for (const [label, viewport] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const bucket = {};
    wire(page, bucket);
    for (const routeName of ['app', 'landing']) {
      await page.goto(BASE + ROUTES[routeName], { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('input[type=file]', { state: 'attached' });
      const empty = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth, inner: window.innerWidth,
        body: document.body.scrollWidth,
      }));
      await openFile(page, path.join(corpus, 'mixed-sizes.pdf'));
      await waitOutcome(page);
      await waitFirstCanvas(page);
      await page.waitForTimeout(800);
      const loaded = await page.evaluate(() => {
        const overflowing = [];
        for (const el of document.querySelectorAll('body *')) {
          const style = getComputedStyle(el);
          if (style.position === 'fixed') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.right > window.innerWidth + 1) {
            // Ignore elements inside an intentionally scrollable container.
            let parent = el.parentElement;
            let insideScroller = false;
            while (parent) {
              const ps = getComputedStyle(parent);
              if (/(auto|scroll|hidden)/.test(ps.overflowX) && parent.scrollWidth > parent.clientWidth) { insideScroller = true; break; }
              parent = parent.parentElement;
            }
            if (!insideScroller) overflowing.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} right=${Math.round(rect.right)} w=${Math.round(rect.width)}`);
          }
        }
        return {
          doc: document.documentElement.scrollWidth, inner: window.innerWidth, body: document.body.scrollWidth,
          overflowing: overflowing.slice(0, 15),
          zoom: document.querySelector('[data-zoom]')?.textContent?.trim(),
        };
      });
      results.layout[`${label}:${routeName}`] = { empty, loaded };
      await snapshot(page, `layout-${label}-${routeName}.png`);
      if (loaded.doc > loaded.inner) bug(`Horizontal document overflow at ${label} (${viewport.width}px) on ${routeName}: scrollWidth ${loaded.doc} > ${loaded.inner}`, { viewport: label, route: routeName });
      if (loaded.overflowing.length) bug(`Elements overflow the viewport at ${label} on ${routeName}: ${loaded.overflowing.join(' ; ')}`, { viewport: label, route: routeName });
    }
    const telemetry = telemetryProblems(bucket);
    results.layout[`${label}:telemetry`] = telemetry;
    await context.close();
  }
}

async function phaseExtra(browser) {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  const bucket = {};
  wire(page, bucket);
  const extra = {};
  const scratch = here;

  // 1. Oversize file (>20 MB) is refused with the published message.
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await openFile(page, path.join(scratch, 'oversize.pdf'));
  extra.oversize = await waitOutcome(page, 20000);

  // 2. 101-page PDF is refused (100 page limit).
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await openFile(page, path.join(scratch, '101-pages.pdf'));
  extra.pages101 = await waitOutcome(page, 60000);

  // 3. Re-upload a second document through the "Upload again" button.
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await openFile(page, path.join(corpus, 'simple-3p.pdf'));
  await waitOutcome(page);
  await waitFirstCanvas(page);
  const reupload = page.getByRole('button', { name: /Upload again/ }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null), reupload.click()]);
  extra.reupload = { chooserOpened: Boolean(chooser) };
  if (chooser) {
    await chooser.setFiles(path.join(corpus, 'twelve-pages.pdf'));
    await page.waitForTimeout(1500);
    extra.reupload.after = await page.evaluate(() => ({
      pages: document.querySelector('[data-viewer-pages]')?.textContent?.trim(),
      file: document.querySelector('[data-viewer-file]')?.textContent?.trim(),
      sheets: document.querySelectorAll('[data-stage] [data-page-index]').length,
      thumbs: document.querySelector('[data-list]')?.children.length,
      download: document.querySelector('[data-original]')?.getAttribute('download'),
      status: document.querySelector('[data-status]')?.textContent?.trim(),
    }));
  }

  // 4. App-shell reset after loading a document.
  await openFile(page, path.join(corpus, 'simple-3p.pdf'));
  await waitOutcome(page);
  await waitFirstCanvas(page);
  const reset = page.locator('[data-app-reset]').first();
  extra.resetPresent = await reset.count() > 0;
  if (extra.resetPresent) {
    await reset.click();
    await page.waitForTimeout(500);
    extra.reset = await page.evaluate(() => ({
      controlsHidden: document.querySelector('[data-controls]')?.hidden,
      sheets: document.querySelectorAll('[data-stage] [data-page-index]').length,
    }));
  }

  // 6. Long unicode filename: info card wraps, no horizontal overflow.
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  const longName = 'Überlanges Dokument – '.repeat(6) + 'Prüfung.pdf';
  await openFile(page, path.join(scratch, longName));
  await waitOutcome(page);
  await waitFirstCanvas(page);
  extra.longName = await page.evaluate(() => {
    const dd = document.querySelector('[data-viewer-file]');
    const studio = document.querySelector('.pdf-crop-studio');
    return {
      file: dd?.textContent?.trim(),
      fileOverflow: dd ? dd.scrollWidth > dd.clientWidth + 1 : null,
      doc: document.documentElement.scrollWidth,
      inner: window.innerWidth,
      studio: studio ? { sw: studio.scrollWidth, cw: studio.clientWidth } : null,
    };
  });
  if (extra.longName.doc > extra.longName.inner) bug(`Long unicode file name causes horizontal overflow (${extra.longName.doc} > ${extra.longName.inner})`, { fixture: 'long unicode name' });
  await snapshot(page, 'extra-long-unicode-name.png');

  // 7. Drag-and-drop a PDF onto the dropzone.
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  const dropBytes = (await readFile(path.join(corpus, 'tables.pdf'))).toString('base64');
  await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const file = new File([bytes], 'tables.pdf', { type: 'application/pdf' });
    const data = new DataTransfer();
    data.items.add(file);
    const drop = document.querySelector('[data-drop]');
    drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }));
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  }, dropBytes);
  extra.drop = await waitOutcome(page, 30000);
  if (extra.drop.controls) {
    await waitFirstCanvas(page);
    extra.drop.pages = await page.evaluate(() => document.querySelector('[data-viewer-pages]')?.textContent?.trim());
  }

  // 8. Keyboard scrolling of the focused stage.
  await page.goto(BASE + ROUTES.app, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[type=file]', { state: 'attached' });
  await openFile(page, path.join(corpus, 'twelve-pages.pdf'));
  await waitOutcome(page);
  await waitFirstCanvas(page);
  const stage = page.locator('[data-stage]');
  await stage.focus();
  const before = await page.evaluate(() => Math.round(window.scrollY));
  await page.keyboard.press('PageDown');
  await page.waitForTimeout(500);
  await page.keyboard.press('End');
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => Math.round(window.scrollY));
  extra.keyboard = { before, after, current: await page.evaluate(() => document.querySelector('[data-stage] [data-sheet]')?.getAttribute('data-page-index')) };
  if (after <= before) bug('Keyboard scrolling on the focused preview stage does not move the document', { fixture: 'twelve-pages.pdf' });

  const telemetry = telemetryProblems(bucket);
  extra.telemetry = telemetry;
  if (telemetry.consoleErrors.length) bug(`Console errors in extra phase: ${telemetry.consoleErrors.join(' | ')}`, {});
  if (telemetry.pageerrors.length) bug(`Page errors in extra phase: ${telemetry.pageerrors.join(' | ')}`, {});
  if (telemetry.requestfailed.length) bug(`Failed requests in extra phase: ${telemetry.requestfailed.join(' | ')}`, {});
  results.extra = extra;
  await context.close();
}

const phase = process.argv[2] ?? 'all';
const browser = await chromium.launch();
try {
  if (phase === 'corpus' || phase === 'all') await phaseCorpus(browser);
  if (phase === 'deep' || phase === 'all') await phaseDeep(browser);
  if (phase === 'invalid' || phase === 'all') await phaseInvalid(browser);
  if (phase === 'layout' || phase === 'all') await phaseLayout(browser);
  if (phase === 'extra' || phase === 'all') await phaseExtra(browser);
} finally {
  await browser.close();
}
await writeFile(path.join(here, `results-${phase}.json`), JSON.stringify({ results, bugs }, null, 2));
console.log(JSON.stringify({ phase, bugs: bugs.length, bugTitles: bugs.map((b) => b.title) }, null, 2));
