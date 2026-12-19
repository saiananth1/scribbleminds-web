// Organize PDF (Reorder PDF Pages) audit - throwaway script.
// Server: http://127.0.0.1:4361 (already running, never started/killed here).
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/organize-pdf');
const DL = path.join(OUT, 'downloads');
const BASE = 'http://127.0.0.1:4361';
fs.mkdirSync(DL, { recursive: true });
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });

const issues = [];
const passes = [];
let currentTag = 'boot';
const netlog = [];

function watch(page) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      netlog.push({ tag: currentTag, kind: `console.${msg.type()}`, text: msg.text() });
    }
  });
  page.on('pageerror', (err) => netlog.push({ tag: currentTag, kind: 'pageerror', text: String(err) }));
  page.on('requestfailed', (req) => netlog.push({ tag: currentTag, kind: 'requestfailed', text: `${req.url()} ${req.failure()?.errorText ?? ''}` }));
}

function errorsFor(tag) {
  return netlog.filter((entry) => entry.tag === tag && (entry.kind !== 'console.warning' || /error/i.test(entry.text)));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function assertEq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

async function recordIssue(page, { title, severity, steps, fixture, expected, actual }) {
  const id = `issue-${issues.length + 1}`;
  const shot = path.join(OUT, 'shots', `${id}.png`);
  await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
  const consoleErrors = errorsFor(currentTag).map((entry) => `${entry.kind}: ${entry.text}`);
  issues.push({ id, title, severity, steps, fixture, expected, actual, console: consoleErrors, screenshot: shot });
  console.log(`  ISSUE ${id}: ${title} | expected=${expected} actual=${actual}`);
}

async function run(tag, meta, fn) {
  currentTag = tag;
  process.stdout.write(`- ${tag} ... `);
  try {
    await fn();
    passes.push(tag);
    console.log('OK');
  } catch (error) {
    console.log('FAIL');
    await recordIssue(meta.page, {
      title: meta.title ?? tag,
      severity: meta.severity ?? 'medium',
      steps: meta.steps ?? tag,
      fixture: meta.fixture,
      expected: meta.expected ?? 'see assertion',
      actual: error.message,
    });
  }
}

// ---------- PDF helpers (Node side) ----------
async function readTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const texts = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const p = await pdf.getPage(i);
      const content = await p.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(''));
    }
    return texts;
  } finally {
    await task.destroy();
  }
}
async function pageCount(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}
const sourceTextCache = new Map();
async function sourceTexts(name) {
  if (!sourceTextCache.has(name)) sourceTextCache.set(name, await readTexts(fs.readFileSync(path.join(CORPUS, name))));
  return sourceTextCache.get(name);
}

// ---------- Browser helpers ----------
const VIEWPORTS = { desktop: { width: 1440, height: 1000 }, mobile: { width: 390, height: 844 } };
const TALL = { width: 1440, height: 2000 };

async function gotoWorkspace(page, route = '/pdf-tools/organize-pdf/', viewport = VIEWPORTS.desktop) {
  await page.setViewportSize(viewport);
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
  // The button starts disabled until the workspace script attaches.
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Choose PDF');
    return b && !b.disabled;
  }, undefined, { timeout: 30_000 });
}

async function chooseFile(page, filePath) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles(filePath);
}

async function waitRows(page, count, timeout = 45_000) {
  await page.waitForFunction((n) => document.querySelectorAll('[data-list] > li').length === n, count, { timeout });
}
async function rowCount(page) {
  return page.locator('[data-list] > li').count();
}
async function captions(page) {
  return page.$$eval('[data-list] > li', (rows) => rows.map((row) => {
    const cap = [...row.children].find((el) => el.tagName === 'SPAN' && !el.hasAttribute('data-grip'));
    return cap ? cap.textContent.trim() : '';
  }));
}
function sourceOrder(caps) {
  return caps.map((c) => Number(/Page (\d+)/.exec(c)[1]));
}
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
async function statusText(page) {
  return page.locator('[data-status]').first().textContent();
}
async function errorText(page) {
  return page.locator('[data-error]').first().textContent();
}
async function waitError(page, timeout = 30_000) {
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-error]');
    return el && el.textContent && el.textContent.trim().length > 0;
  }, undefined, { timeout });
  return errorText(page);
}

async function saveAndDownload(page, saveDir) {
  await page.getByRole('button', { name: /Save page order/ }).click();
  const link = page.getByRole('link', { name: /Download PDF/ }).first();
  await link.waitFor({ state: 'visible', timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const suggested = download.suggestedFilename();
  const saved = path.join(saveDir, suggested);
  fs.mkdirSync(saveDir, { recursive: true });
  await download.saveAs(saved);
  return { path: saved, name: suggested, bytes: fs.readFileSync(saved) };
}

async function overflowReport(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.right > window.innerWidth + 1 || rect.left < -1) {
        bad.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).slice(0, 2).join('.') : ''} [${Math.round(rect.left)},${Math.round(rect.right)}]`);
      }
    }
    return {
      viewport: window.innerWidth,
      scrollWidth: doc.scrollWidth,
      horizontal: doc.scrollWidth > window.innerWidth,
      offenders: [...new Set(bad)].slice(0, 12),
    };
  });
}

// ---------- Corpus ----------
const CORPUS_PDFS = [
  ['acroform.pdf', 1], ['attachment.pdf', 1], ['blank-mixed.pdf', 4], ['images.pdf', 2],
  ['mixed-sizes.pdf', 5], ['one-page.pdf', 1], ['rotated.pdf', 4], ['scanned.pdf', 1],
  ['simple-3p.pdf', 3], ['sixty-pages.pdf', 60], ['tables.pdf', 2], ['twelve-pages.pdf', 12],
];

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, viewport: VIEWPORTS.desktop });
  const page = await context.newPage();
  watch(page);

  // ============ Phase 1: corpus acceptance + core reorder/save/reopen ============
  for (const [name, expectedPages] of CORPUS_PDFS) {
    const filePath = path.join(CORPUS, name);
    const texts = await sourceTexts(name);
    const tag = `corpus:${name}`;
    await run(tag, {
      page, fixture: name, severity: 'high',
      title: `Corpus PDF ${name} fails in organize-pdf`,
      expected: `opens with ${expectedPages} page rows and saves a reordered copy`,
      actual: 'see assertion',
    }, async () => {
      await gotoWorkspace(page);
      await chooseFile(page, filePath);
      await waitRows(page, expectedPages);
      assertEq(await rowCount(page), expectedPages, 'row count');
      const status = await statusText(page);
      assert(status.includes(name) && status.includes(`${expectedPages} page`), `status should name file and page count, got: ${status}`);
      const caps = await captions(page);
      assertEq(caps, texts.map((_, i) => `Page ${i + 1}`), 'initial captions');

      if (expectedPages > 1) {
        // Move first page down one step, then reset.
        await page.getByRole('button', { name: 'Move page 1 down' }).click();
        assertEq((await captions(page))[0], 'Position 1 · Page 2', 'caption after move down');
        assertEq(sourceOrder(await captions(page)), [2, 1, ...range(expectedPages).slice(2)], 'order after move down');
        await page.getByRole('button', { name: 'Reset pages to original order' }).click();
        assertEq(sourceOrder(await captions(page)), range(expectedPages), 'order after reset');
      } else {
        assert(await page.getByRole('button', { name: 'Move page 1 up' }).isDisabled(), 'single page Move up should be disabled');
        assert(await page.getByRole('button', { name: 'Move page 1 down' }).isDisabled(), 'single page Move down should be disabled');
      }
      assert(await page.getByRole('button', { name: 'Reset pages to original order' }).isDisabled(), 'reset disabled in original order');

      // Reorder (page 1 to the end via move down repeated) and save.
      const targetOrder = texts.map((_, i) => (i + 1) % expectedPages + 1); // [2,3,...,N,1]
      for (let i = 0; i < expectedPages - 1; i += 1) {
        await page.getByRole('button', { name: 'Move page 1 down' }).click();
      }
      const saved = await saveAndDownload(page, path.join(DL, name.replace(/\.[^.]+$/, '')));
      assertEq(await pageCount(saved.bytes), expectedPages, 'downloaded page count');
      assertEq(await readTexts(saved.bytes), targetOrder.map((n) => texts[n - 1]), 'downloaded page order');

      // Re-open the download in the tool.
      await page.getByRole('button', { name: 'Start over' }).click();
      await chooseFile(page, saved.path);
      await waitRows(page, expectedPages);
      assertEq(await rowCount(page), expectedPages, 're-opened download row count');
    });
  }

  // ============ Phase 2: rejected inputs ============
  const rejects = [
    ['corrupt.pdf', /could not be opened|fresh copy/i, 'corrupt.pdf'],
    ['zero-byte.pdf', /nonempty PDF/i, 'zero-byte.pdf'],
    ['not-a-pdf.pdf', /not a readable PDF|could not be opened|fresh copy/i, 'not-a-pdf.pdf'],
  ];
  for (const [name, pattern, label] of rejects) {
    await run(`reject:${label}`, {
      page, fixture: name, severity: 'high',
      title: `Invalid file ${name} is not rejected cleanly`,
      expected: `an inline error matching ${pattern} and no page rows`,
      actual: 'see assertion',
      steps: `Open /pdf-tools/organize-pdf/, choose ${name}.`,
    }, async () => {
      await gotoWorkspace(page);
      await chooseFile(page, path.join(CORPUS, name));
      const error = await waitError(page);
      assert(pattern.test(error), `error text ${JSON.stringify(error)} does not match ${pattern}`);
      assertEq(await rowCount(page), 0, 'rows after rejected file');
      assert(await page.getByRole('button', { name: 'Choose PDF', exact: true }).isEnabled(), 'Choose PDF should stay enabled after rejection');
    });
  }

  await run('reject:protected.pdf', {
    page, fixture: 'protected.pdf', severity: 'high',
    title: 'Password-protected PDF is not rejected with the targeted message',
    expected: '"This PDF is password-protected. Unlock it first, then try again." and no page rows',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/, choose protected.pdf.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'protected.pdf'));
    const error = await waitError(page);
    assertEq(error.trim(), 'This PDF is password-protected. Unlock it first, then try again.', 'protected error');
    assertEq(await rowCount(page), 0, 'rows after protected file');
    // Recovery: a valid file right after the error must open.
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    assertEq(await errorText(page), '', 'error should clear after a valid choice');
  });

  await run('reject:non-pdf-extension', {
    page, fixture: 'complex.md', severity: 'medium',
    title: 'Non-PDF file accepted or not rejected',
    expected: 'an inline error and no page rows',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/, choose complex.md.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'complex.md'));
    const error = await waitError(page);
    assert(/must be a nonempty PDF/i.test(error), `unexpected error: ${error}`);
    assertEq(await rowCount(page), 0, 'rows after non-PDF');
  });

  // 21 MB file exceeds the 20 MB limit.
  const bigPath = path.join(OUT, 'oversize-21mb.pdf');
  if (!fs.existsSync(bigPath)) {
    const head = Buffer.from('%PDF-1.4\n% oversized fixture for limit check\n');
    fs.writeFileSync(bigPath, Buffer.concat([head, Buffer.alloc(21 * 1024 * 1024, 0x20)]));
  }
  await run('reject:oversize', {
    page, fixture: 'oversize-21mb.pdf (generated)', severity: 'medium',
    title: 'PDF over 20 MB is accepted',
    expected: 'an inline error naming the 20 MB limit and no page rows',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/, choose a 21 MB PDF.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, bigPath);
    const error = await waitError(page);
    assert(/nonempty PDF no larger than 20 MB/i.test(error), `unexpected error: ${error}`);
    assertEq(await rowCount(page), 0, 'rows after oversize');
  });

  // 101 pages exceeds the 100-page limit.
  const manyPath = path.join(OUT, 'over-100-pages.pdf');
  if (!fs.existsSync(manyPath)) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 101; i += 1) doc.addPage([200, 200]);
    fs.writeFileSync(manyPath, await doc.save());
  }
  await run('reject:over-100-pages', {
    page, fixture: 'over-100-pages.pdf (generated)', severity: 'medium',
    title: 'PDF over 100 pages is accepted',
    expected: 'an inline error naming the 100-page limit and no page rows',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/, choose a 101-page PDF.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, manyPath);
    const error = await waitError(page);
    assert(/no more than 100 pages/i.test(error), `unexpected error: ${error}`);
    assertEq(await rowCount(page), 0, 'rows after over-limit');
  });

  // ============ Phase 3: interactions on twelve-pages ============
  const twelve = path.join(CORPUS, 'twelve-pages.pdf');
  const twelveTexts = await sourceTexts('twelve-pages.pdf');

  await run('interact:buttons-boundaries', {
    page, fixture: 'twelve-pages.pdf', severity: 'high',
    title: 'Move up/down boundary buttons misbehave',
    expected: 'first row Move up disabled, last row Move down disabled, moving updates captions',
    actual: 'see assertion',
    steps: 'Load twelve-pages.pdf, inspect first/last row move buttons.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, twelve);
    await waitRows(page, 12);
    assert(await page.getByRole('button', { name: 'Move page 1 up' }).isDisabled(), 'first row Move up should be disabled');
    assert(await page.getByRole('button', { name: 'Move page 12 down' }).isDisabled(), 'last row Move down should be disabled');
    assert(!(await page.getByRole('button', { name: 'Move page 1 down' }).isDisabled()), 'first row Move down should be enabled');
    await page.getByRole('button', { name: 'Move page 12 up' }).click();
    assertEq((await captions(page))[11], 'Position 12 · Page 11', 'last row after move up');
    assertEq((await captions(page))[10], 'Position 11 · Page 12', 'second last after move up');
    // Move back down.
    await page.getByRole('button', { name: 'Move page 12 down' }).click();
    assertEq((await captions(page))[11], 'Page 12', 'back to original position caption');
  });

  await run('interact:drag', {
    page, fixture: 'twelve-pages.pdf', severity: 'high',
    title: 'Drag reorder does not reorder pages',
    expected: 'dragging row 1 onto row 3 yields order 2,3,1,4,…; dragging onto itself changes nothing',
    actual: 'see assertion',
    steps: 'Load twelve-pages.pdf in a tall viewport so both rows are visible, drag row 1 to row 3, then drag row 1 onto itself.',
  }, async () => {
    await gotoWorkspace(page, '/pdf-tools/organize-pdf/', TALL);
    await chooseFile(page, twelve);
    await waitRows(page, 12);
    const rows = page.locator('[data-list] > li');
    await rows.nth(0).dragTo(rows.nth(2));
    assertEq(sourceOrder(await captions(page)).slice(0, 4), [2, 3, 1, 4], 'order after drag 1→3');
    // Drag onto itself must be a no-op.
    await rows.nth(1).dragTo(rows.nth(1));
    assertEq(sourceOrder(await captions(page)).slice(0, 4), [2, 3, 1, 4], 'order after self drag');
    // Save the dragged order and read it back.
    const saved = await saveAndDownload(page, path.join(DL, 'drag'));
    const expectedSources = [2, 3, 1, ...range(12).slice(3)];
    assertEq(await readTexts(saved.bytes), expectedSources.map((n) => twelveTexts[n - 1]), 'dragged download order');
  });

  await run('interact:drag-row4-to-first', {
    page, fixture: 'twelve-pages.pdf', severity: 'high',
    title: 'Dragging a row upward does not work',
    expected: 'dragging row 4 onto row 1 yields order 4,1,2,3,5…',
    actual: 'see assertion',
    steps: 'Load twelve-pages.pdf in a tall viewport, drag row 4 onto row 1, then drag the moved row back.',
  }, async () => {
    await gotoWorkspace(page, '/pdf-tools/organize-pdf/', TALL);
    await chooseFile(page, twelve);
    await waitRows(page, 12);
    const rows = page.locator('[data-list] > li');
    await rows.nth(3).dragTo(rows.nth(0));
    assertEq(sourceOrder(await captions(page)).slice(0, 5), [4, 1, 2, 3, 5], 'order after drag 4→1');
    await rows.nth(0).dragTo(rows.nth(3));
    assertEq(sourceOrder(await captions(page)).slice(0, 5), [1, 2, 3, 4, 5], 'order after dragging back');
  });

  await run('interact:keyboard-focus', {
    page, fixture: 'simple-3p.pdf', severity: 'medium',
    title: 'Keyboard move does not keep focus on the moved row',
    expected: 'after Enter on Move down, focus is on the moved page’s next move button',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf, focus Move page 1 down, press Enter twice.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await page.getByRole('button', { name: 'Move page 1 down' }).focus();
    await page.keyboard.press('Enter');
    let focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    assertEq(focused, 'Move page 1 down', 'focus after first move');
    await page.keyboard.press('Enter');
    focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    assertEq(focused, 'Move page 1 up', 'focus after second move (down now disabled)');
  });

  await run('interact:preview-controls', {
    page, fixture: 'twelve-pages.pdf', severity: 'medium',
    title: 'Preview controls misbehave',
    expected: 'Preview opens the drawer on the chosen page; zoom in/out/fit update the zoom; Close hides the drawer',
    actual: 'see assertion',
    steps: 'Load twelve-pages.pdf, click Preview page 4, use zoom controls, close.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, twelve);
    await waitRows(page, 12);
    const drawer = page.locator('[data-preview-drawer]').first();
    assert(await drawer.isHidden(), 'preview drawer should start hidden for 12 pages');
    await page.getByRole('button', { name: 'Preview page 4' }).click();
    await drawer.waitFor({ state: 'visible' });
    const current = page.locator('[data-list] > li[data-current]');
    await current.waitFor();
    assert((await current.textContent()).includes('Page 4'), `current row should be Page 4, got ${await current.textContent()}`);
    const zoom = page.locator('[data-zoom]').first();
    assertEq((await zoom.textContent()).trim(), '100%', 'initial zoom');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    assertEq((await zoom.textContent()).trim(), '125%', 'zoom after in');
    await page.getByRole('button', { name: 'Zoom out' }).click();
    assertEq((await zoom.textContent()).trim(), '100%', 'zoom after out');
    await page.getByRole('button', { name: 'Fit width' }).click();
    assert(/^\d+%$/.test((await zoom.textContent()).trim()), 'fit should set a percentage');
    await page.getByRole('button', { name: 'Close preview' }).click();
    assert(await drawer.isHidden(), 'preview drawer should hide after Close preview');
  });

  await run('interact:sidebar-hint', {
    page, fixture: 'simple-3p.pdf', severity: 'low',
    title: 'Sidebar hint names the wrong move controls',
    expected: 'the hint matches the actual Move up / Move down buttons',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf and read the hint in the Settings sidebar.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const hint = await page.locator('.pdf-studio-sidebar .pdf-hint').first().textContent();
    assert(!/Move left and Move right/i.test(hint), `hint says "${hint.trim()}" but the row buttons are Move up / Move down`);
  });

  await run('interact:preview-single-page', {
    page, fixture: 'one-page.pdf', severity: 'low',
    title: 'Preview fails on a one-page document',
    expected: 'drawer opens and renders page 1',
    actual: 'see assertion',
    steps: 'Load one-page.pdf, click Preview page 1.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'one-page.pdf'));
    await waitRows(page, 1);
    await page.getByRole('button', { name: 'Preview page 1' }).click();
    await page.locator('[data-preview-drawer]').first().waitFor({ state: 'visible' });
    await page.waitForFunction(() => /ready/i.test(document.querySelector('[data-preview-status]')?.textContent ?? ''), undefined, { timeout: 20_000 });
  });

  await run('interact:reset-focus-and-status', {
    page, fixture: 'simple-3p.pdf', severity: 'low',
    title: 'Reset order feedback is missing',
    expected: 'reset enabled after move, status announced, reset disabled again after reset',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf, move page 3 up, click Reset order.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const reset = page.getByRole('button', { name: 'Reset pages to original order' });
    assert(await reset.isDisabled(), 'reset should start disabled');
    await page.getByRole('button', { name: 'Move page 3 up' }).click();
    assert(await reset.isEnabled(), 'reset should enable after a move');
    await reset.click();
    assert(/Page order reset to the original sequence/.test(await statusText(page)), `reset status, got ${await statusText(page)}`);
    assert(await reset.isDisabled(), 'reset should be disabled again');
    assertEq((await captions(page)).map((c) => c.replace(/^Position \d+ · /, '')), ['Page 1', 'Page 2', 'Page 3'], 'order after reset');
  });

  await run('interact:upload-again', {
    page, fixture: 'simple-3p.pdf', severity: 'medium',
    title: 'Upload again does not replace the document',
    expected: 'choosing twelve-pages.pdf via Upload again replaces the 3-page document with 12 rows',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf, click Upload again, choose twelve-pages.pdf.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Upload again' }).click(),
    ]);
    await chooser.setFiles(twelve);
    await waitRows(page, 12);
    assert((await statusText(page)).includes('twelve-pages.pdf'), 'upload again should replace the document');
  });

  await run('interact:save-without-changes', {
    page, fixture: 'simple-3p.pdf', severity: 'high',
    title: 'Saving without reordering produces a broken download',
    expected: 'download contains pages 1,2,3 in the original order',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf and click Save page order without moving anything.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const saved = await saveAndDownload(page, path.join(DL, 'no-change'));
    assertEq(await readTexts(saved.bytes), await sourceTexts('simple-3p.pdf'), 'unchanged download order');
  });

  await run('interact:results-invalidate-on-move', {
    page, fixture: 'simple-3p.pdf', severity: 'medium',
    title: 'Download stays stale after reordering again',
    expected: 'moving a page after saving hides the previous download and re-enables Save page order',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf, save, then move page 1 down.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await saveAndDownload(page, path.join(DL, 'invalidate'));
    await page.getByRole('button', { name: 'Move page 1 down' }).click();
    assert(!(await page.getByRole('link', { name: /Download PDF/ }).isVisible().catch(() => false)), 'stale download link should be hidden after a move');
    assert(await page.getByRole('button', { name: /Save page order/ }).isVisible(), 'Save page order should be available again');
  });

  await run('interact:preview-follows-move', {
    page, fixture: 'simple-3p.pdf', severity: 'medium',
    title: 'Preview does not follow the page after moving it',
    expected: 'with page 2 previewed, moving page 2 down keeps the preview on page 2',
    actual: 'see assertion',
    steps: 'Load simple-3p.pdf, click Preview page 2, click Move page 2 down.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await page.getByRole('button', { name: 'Preview page 2' }).click();
    await page.waitForTimeout(500);
    let current = await page.locator('[data-list] > li[data-current]').textContent();
    assert(current.includes('Page 2'), `preview should start on Page 2, got ${current}`);
    await page.getByRole('button', { name: 'Move page 2 down' }).click();
    await page.waitForTimeout(500);
    current = await page.locator('[data-list] > li[data-current]').textContent();
    assert(current.includes('Page 2'), `preview should stay on Page 2 after move, got ${current}`);
    const sheet = await page.locator('[data-sheet]').first().getAttribute('aria-label');
    assertEq(sheet, 'Page 2', 'preview sheet after move');
  });

  await run('interact:empty-save-guard', {
    page, fixture: '(none)', severity: 'medium',
    title: 'Save page order is clickable without a document',
    expected: 'Save page order is disabled until a PDF is loaded',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/ and inspect Save page order without choosing a file.',
  }, async () => {
    await gotoWorkspace(page);
    const runButton = page.getByRole('button', { name: /Save page order/ });
    // The controls fieldset is hidden until a PDF is open; the button must not be reachable.
    const reachable = await runButton.isVisible().catch(() => false);
    assert(!reachable, 'Save page order should not be visible before a PDF is chosen');
  });

  await run('interact:drop-zone', {
    page, fixture: 'simple-3p.pdf', severity: 'medium',
    title: 'Dropping a PDF onto the drop zone does not load it',
    expected: 'the dropped PDF opens with 3 page rows',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/ and dispatch a file drop with simple-3p.pdf on the drop zone.',
  }, async () => {
    await gotoWorkspace(page);
    const bytes = fs.readFileSync(path.join(CORPUS, 'simple-3p.pdf')).toString('base64');
    await page.evaluate(({ bytes }) => {
      const binary = atob(bytes);
      const arr = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) arr[i] = binary.charCodeAt(i);
      const file = new File([arr], 'simple-3p.pdf', { type: 'application/pdf' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const zone = document.querySelector('[data-drop]');
      zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, { bytes });
    await waitRows(page, 3);
  });

  await run('interact:drop-two-pdfs', {
    page, fixture: 'simple-3p.pdf + one-page.pdf', severity: 'medium',
    title: 'Dropping two PDFs at once is not rejected',
    expected: '"Choose one PDF." and no page rows',
    actual: 'see assertion',
    steps: 'Open /pdf-tools/organize-pdf/ and drop two PDFs together.',
  }, async () => {
    await gotoWorkspace(page);
    const payload = ['simple-3p.pdf', 'one-page.pdf'].map((name) => ({ name, bytes: fs.readFileSync(path.join(CORPUS, name)).toString('base64') }));
    await page.evaluate(({ payload }) => {
      const dt = new DataTransfer();
      for (const { name, bytes } of payload) {
        const binary = atob(bytes);
        const arr = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) arr[i] = binary.charCodeAt(i);
        dt.items.add(new File([arr], name, { type: 'application/pdf' }));
      }
      const zone = document.querySelector('[data-drop]');
      zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, { payload });
    const error = await waitError(page);
    assert(/Choose one PDF/i.test(error), `unexpected error: ${error}`);
    assertEq(await rowCount(page), 0, 'rows after multi-drop');
  });

  // ============ Phase 4: sixty-pages sanity ============
  await run('pages:sixty-move-across-list', {
    page, fixture: 'sixty-pages.pdf', severity: 'high',
    title: 'Moving pages in a 60-page document corrupts the order',
    expected: 'moving page 60 up three times leaves order …60,57,58,59 with page 60 at position 57; reset restores 1…60',
    actual: 'see assertion',
    steps: 'Load sixty-pages.pdf, move page 60 up three times, verify captions, reset.',
  }, async () => {
    await gotoWorkspace(page);
    await chooseFile(page, path.join(CORPUS, 'sixty-pages.pdf'));
    await waitRows(page, 60);
    for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Move page 60 up' }).click();
    const caps = await captions(page);
    assertEq(caps[56].replace(/^Position \d+ · /, ''), 'Page 60', 'page 60 at index 56');
    assertEq(caps[57].replace(/^Position \d+ · /, ''), 'Page 57', 'page 57 after it');
    await page.getByRole('button', { name: 'Reset pages to original order' }).click();
    const after = await captions(page);
    assertEq(after.slice(-3).map((c) => c.replace(/^Position \d+ · /, '')), ['Page 58', 'Page 59', 'Page 60'], 'reset tail');
  });

  // ============ Phase 5: layout at both viewports ============
  for (const [label, viewport] of Object.entries(VIEWPORTS)) {
    await run(`layout:${label}`, {
      page, fixture: 'twelve-pages.pdf', severity: 'high',
      title: `Horizontal overflow at ${label} viewport`,
      expected: 'no horizontal page scroll and all controls inside the viewport',
      actual: 'see assertion',
      steps: `Set viewport ${viewport.width}x${viewport.height}, open the tool, load twelve-pages.pdf.`,
    }, async () => {
      await gotoWorkspace(page, '/pdf-tools/organize-pdf/', viewport);
      let report = await overflowReport(page);
      assert(!report.horizontal, `horizontal overflow before load: scrollWidth ${report.scrollWidth} > ${report.viewport}`);
      await chooseFile(page, twelve);
      await waitRows(page, 12);
      report = await overflowReport(page);
      assert(!report.horizontal, `horizontal overflow after load: scrollWidth ${report.scrollWidth} > ${report.viewport}; offenders ${report.offenders.join(', ')}`);
      await page.screenshot({ path: path.join(OUT, 'shots', `layout-${label}-loaded.png`), fullPage: true });
      // Save and check the results state too.
      await saveAndDownload(page, path.join(DL, `layout-${label}`));
      report = await overflowReport(page);
      assert(!report.horizontal, `horizontal overflow after save: scrollWidth ${report.scrollWidth} > ${report.viewport}; offenders ${report.offenders.join(', ')}`);
      await page.screenshot({ path: path.join(OUT, 'shots', `layout-${label}-saved.png`), fullPage: true });
    });
  }

  // ============ Phase 5b: mobile interaction ============
  await run('mobile:interaction', {
    page, fixture: 'simple-3p.pdf', severity: 'high',
    title: 'Reordering does not work at the mobile viewport',
    expected: 'move page 3 up, reset, save and download all work at 390x844',
    actual: 'see assertion',
    steps: 'Set viewport 390x844, open the tool, load simple-3p.pdf, move page 3 up, reset, move again, save, download.',
  }, async () => {
    await gotoWorkspace(page, '/pdf-tools/organize-pdf/', VIEWPORTS.mobile);
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await page.getByRole('button', { name: 'Move page 3 up' }).click();
    assertEq(sourceOrder(await captions(page)), [1, 3, 2], 'mobile order after move');
    await page.getByRole('button', { name: 'Reset pages to original order' }).click();
    assertEq(sourceOrder(await captions(page)), [1, 2, 3], 'mobile order after reset');
    await page.getByRole('button', { name: 'Move page 2 down' }).click();
    const saved = await saveAndDownload(page, path.join(DL, 'mobile'));
    const texts = await sourceTexts('simple-3p.pdf');
    assertEq(await readTexts(saved.bytes), [texts[0], texts[2], texts[1]], 'mobile download order');
    await page.screenshot({ path: path.join(OUT, 'shots', 'mobile-saved.png'), fullPage: true });
  });

  // ============ Phase 6: app route ============
  await run('app:route', {
    page, fixture: 'simple-3p.pdf', severity: 'high',
    title: 'App route /app/organize-pdf/ misbehaves',
    expected: 'loads, reorders, saves and downloads a 3-page PDF',
    actual: 'see assertion',
    steps: 'Open /app/organize-pdf/, load simple-3p.pdf, move page 3 up, save and download.',
  }, async () => {
    await gotoWorkspace(page, '/app/organize-pdf/');
    await chooseFile(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    // 3 pages <= 10: app route should reveal the preview drawer.
    assert(await page.locator('[data-preview-drawer]').first().isVisible(), 'preview drawer should be visible for <=10 pages in the app');
    await page.getByRole('button', { name: 'Move page 3 up' }).click();
    const saved = await saveAndDownload(page, path.join(DL, 'app'));
    const texts = await sourceTexts('simple-3p.pdf');
    assertEq(await readTexts(saved.bytes), [texts[0], texts[2], texts[1]], 'app download order');
  });

  // ============ Report ============
  const report = { passes, issues, netlog: netlog.filter((entry) => entry.kind !== 'console.warning') };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\n\n==== SUMMARY ====`);
  console.log(`passed: ${passes.length}, issues: ${issues.length}`);
  for (const issue of issues) console.log(`- [${issue.severity}] ${issue.title} :: ${issue.actual}`);
  console.log(`netlog entries: ${report.netlog.length}`);
  for (const entry of report.netlog) console.log(`  ${entry.tag} ${entry.kind}: ${entry.text.slice(0, 200)}`);

  await browser.close();
}

main().catch(async (error) => {
  console.error('FATAL', error);
  process.exitCode = 1;
});
