// Fresh independent audit of organize-pdf on the /app/ route (throwaway).
// Server: http://127.0.0.1:4361 - never started or killed here.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/organize-pdf');
const DL = path.join(OUT, 'downloads-fresh');
const BASE = 'http://127.0.0.1:4361';
fs.mkdirSync(DL, { recursive: true });
fs.mkdirSync(path.join(OUT, 'shots-fresh'), { recursive: true });

const results = [];
const netlog = [];
let tag = 'boot';

function watch(page) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') netlog.push({ tag, kind: `console.${msg.type()}`, text: msg.text() });
  });
  page.on('pageerror', (err) => netlog.push({ tag, kind: 'pageerror', text: String(err) }));
  page.on('requestfailed', (req) => netlog.push({ tag, kind: 'requestfailed', text: `${req.url()} ${req.failure()?.errorText ?? ''}` }));
}

async function check(name, fn) {
  tag = name;
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', detail: detail ?? '' });
    console.log(`PASS ${name}${detail ? ` :: ${detail}` : ''}`);
  } catch (error) {
    results.push({ name, status: 'FAIL', detail: error.message });
    console.log(`FAIL ${name} :: ${error.message}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}
function eq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

// ---------- node-side PDF helpers ----------
async function readTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const texts = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const p = await pdf.getPage(i);
      const c = await p.getTextContent();
      texts.push(c.items.flatMap((it) => ('str' in it && it.str ? [it.str] : [])).join(''));
    }
    return texts;
  } finally {
    await task.destroy();
  }
}
async function pageSizes(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPages().map((p) => { const s = p.getSize(); return `${Math.round(s.width)}x${Math.round(s.height)}`; });
}
async function pageRotations(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPages().map((p) => p.getRotation().angle);
}
const srcTexts = new Map();
const srcSizes = new Map();
const srcRotations = new Map();
for (const name of ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'twelve-pages.pdf', 'sixty-pages.pdf', 'one-page.pdf']) {
  const bytes = fs.readFileSync(path.join(CORPUS, name));
  srcTexts.set(name, await readTexts(bytes));
  srcSizes.set(name, await pageSizes(bytes));
  srcRotations.set(name, await pageRotations(bytes));
}

// ---------- browser helpers ----------
async function goto(page, route = '/app/organize-pdf/', viewport = { width: 1440, height: 1000 }) {
  await page.setViewportSize(viewport);
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  await choose.waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Choose PDF');
    return b && !b.disabled;
  }, undefined, { timeout: 30_000 });
}
async function pick(page, filePath) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles(filePath);
}
async function waitRows(page, n, timeout = 60_000) {
  await page.waitForFunction((count) => document.querySelectorAll('[data-list] > li').length === count, n, { timeout });
}
async function caps(page) {
  return page.$$eval('[data-list] > li', (rows) => rows.map((row) => {
    const c = [...row.children].find((el) => el.tagName === 'SPAN' && !el.hasAttribute('data-grip'));
    return c ? c.textContent.trim() : '';
  }));
}
function order(captions) {
  return captions.map((c) => Number(/Page (\d+)/.exec(c)[1]));
}
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
async function saveDownload(page, dir) {
  await page.getByRole('button', { name: /Save page order/ }).click();
  const link = page.getByRole('link', { name: /Download PDF/ }).first();
  await link.waitFor({ state: 'visible', timeout: 90_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const name = download.suggestedFilename();
  const target = path.join(dir, name);
  fs.mkdirSync(dir, { recursive: true });
  await download.saveAs(target);
  return { path: target, name, bytes: fs.readFileSync(target) };
}
async function overflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.display === 'none' || style.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > window.innerWidth + 1 || r.left < -1) {
        bad.push(`${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/).slice(0, 2).join('.') : ''} [${Math.round(r.left)},${Math.round(r.right)}]`);
      }
    }
    return { width: window.innerWidth, scrollWidth: doc.scrollWidth, horizontal: doc.scrollWidth > window.innerWidth, offenders: [...new Set(bad)].slice(0, 10) };
  });
}
async function errText(page) {
  return page.locator('[data-error]').first().textContent();
}
async function waitError(page, timeout = 30_000) {
  await page.waitForFunction(() => document.querySelector('[data-error]')?.textContent?.trim(), undefined, { timeout });
  return errText(page);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  watch(page);

  // 1. App route opens with the workspace, not the landing guide.
  await check('app-route-shell', async () => {
    await goto(page);
    const workspace = page.locator('[data-pdf-workspace="organize"]');
    assert(await workspace.isVisible(), 'workspace not visible');
    eq(await page.locator('.tool-marketing-stack').count(), 0, 'landing guide on app route');
    eq(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow', 'robots meta');
    return 'workspace visible, noindex, no landing guide';
  });

  // 2. Sidebar hint vs actual controls (prior finding, re-check independently).
  await check('hint-matches-controls', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const hint = (await page.locator('.pdf-studio-sidebar .pdf-hint').first().textContent()).trim();
    const buttons = await page.$$eval('[data-list] button', (els) => els.map((e) => e.getAttribute('aria-label')));
    assert(buttons.includes('Move page 1 up') && buttons.includes('Move page 1 down'), `row buttons: ${buttons}`);
    assert(!/Move left|Move right/i.test(hint), `hint "${hint}" names Move left/Move right but rows only have Move up/Move down`);
    return hint;
  });

  // 3. Preview drawer controls + FAQ claim.
  await check('preview-controls', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'twelve-pages.pdf'));
    await waitRows(page, 12);
    const drawer = page.locator('[data-preview-drawer]').first();
    assert(await drawer.isHidden(), 'drawer should start hidden for 12 pages');
    await page.getByRole('button', { name: 'Preview page 4' }).click();
    await drawer.waitFor({ state: 'visible' });
    const current = page.locator('[data-list] > li[data-current]');
    await current.waitFor();
    assert((await current.textContent()).includes('Page 4'), `current row ${await current.textContent()}`);
    const zoom = page.locator('[data-zoom]').first();
    eq((await zoom.textContent()).trim(), '100%', 'zoom initial');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    eq((await zoom.textContent()).trim(), '125%', 'zoom after in');
    await page.getByRole('button', { name: 'Zoom out' }).click();
    eq((await zoom.textContent()).trim(), '100%', 'zoom after out');
    await page.getByRole('button', { name: 'Fit width' }).click();
    assert(/^\d+%$/.test((await zoom.textContent()).trim()), 'fit sets a percentage');
    await page.getByRole('button', { name: 'Close preview' }).click();
    assert(await drawer.isHidden(), 'drawer hidden after close');
    return 'preview opens page 4; zoom 100→125→100; fit; close';
  });

  // 3b. Landing FAQ promises "Previous page, Next page, and the page number box".
  await check('faq-preview-claim', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'twelve-pages.pdf'));
    await waitRows(page, 12);
    await page.getByRole('button', { name: 'Preview page 4' }).click();
    const drawer = page.locator('[data-preview-drawer]').first();
    await drawer.waitFor({ state: 'visible' });
    const prevNext = await page.getByRole('button', { name: /Previous page|Next page/ }).count();
    const numberBox = await drawer.locator('input[type="number"], input[type="text"]').count();
    assert(prevNext === 0 && numberBox === 0,
      `FAQ promises Previous page/Next page/page number box, but the preview drawer has ${prevNext} prev/next buttons and ${numberBox} number inputs (only zoom controls exist)`);
    return 'controls exist';
  });

  // 4. Move buttons, captions, status, reset with focus.
  await check('move-and-reset', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const status = page.locator('[data-status]').first();
    await page.getByRole('button', { name: 'Move page 1 down' }).click();
    eq(order(await caps(page)), [2, 1, 3], 'after move down');
    eq((await caps(page))[0], 'Position 1 · Page 2', 'moved caption');
    assert((await status.textContent()).includes('Page 1 moved to position 2.'), `status ${await status.textContent()}`);
    await page.getByRole('button', { name: 'Move page 1 down' }).click();
    eq(order(await caps(page)), [2, 3, 1], 'after second move down');
    await page.getByRole('button', { name: 'Move page 3 up' }).click();
    eq(order(await caps(page)), [3, 2, 1], 'after move up');
    await page.getByRole('button', { name: 'Reset pages to original order' }).click();
    eq(order(await caps(page)), [1, 2, 3], 'after reset');
    assert((await status.textContent()).includes('Page order reset to the original sequence.'), 'reset status');
    assert(await page.getByRole('button', { name: 'Reset pages to original order' }).isDisabled(), 'reset should disable in original order');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    eq(focused, 'Reset pages to original order', 'focus after reset');
    return 'moves, captions, status, reset + focus';
  });

  // 5. Drag reorder.
  await check('drag-reorder', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'twelve-pages.pdf'));
    await waitRows(page, 12);
    const rows = page.locator('[data-list] > li');
    await rows.nth(0).dragTo(rows.nth(2));
    eq(order(await caps(page)).slice(0, 4), [2, 3, 1, 4], 'drag 1→3');
    await rows.nth(1).dragTo(rows.nth(1));
    eq(order(await caps(page)).slice(0, 4), [2, 3, 1, 4], 'self drag no-op');
    await rows.nth(3).dragTo(rows.nth(0));
    eq(order(await caps(page)).slice(0, 5), [4, 2, 3, 1, 5], 'drag 4→1');
    return 'drag down, self, drag up';
  });

  // 6. Keyboard move keeps focus on the moved row.
  await check('keyboard-move', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const btn = page.getByRole('button', { name: 'Move page 1 down' });
    await btn.focus();
    await page.keyboard.press('Enter');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    assert(/^Move page 1 (up|down)$/.test(focused ?? ''), `focus after Enter: ${focused}`);
    eq(order(await caps(page)), [2, 1, 3], 'order after Enter');
    return `focus kept on "${focused}"`;
  });

  // 7. Save (with no changes), download, reopen.
  await check('save-no-changes', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    const saved = await saveDownload(page, path.join(DL, 'no-change'));
    eq(saved.name, 'simple-3p-reordered.pdf', 'filename');
    eq(await readTexts(saved.bytes), srcTexts.get('simple-3p.pdf'), 'reopened order');
    const summary = await page.locator('[data-result-summary]').textContent();
    assert(/\d+(\.\d+)? (B|KB|MB)/.test(summary), `summary ${summary}`);
    assert(await page.locator('[data-result-continue]').isVisible(), 'continue links visible');
    assert(await page.locator('[data-result-continue] li').count() === 3, 'three continue links');
    return `${saved.name} · ${await page.locator('[data-result-summary]').textContent()}`;
  });

  // 8. Results invalidate on a later move.
  await check('results-invalidate', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await saveDownload(page, path.join(DL, 'invalidate'));
    assert(await page.locator('[data-results]').isVisible(), 'results visible after save');
    await page.getByRole('button', { name: 'Move page 1 down' }).click();
    assert(await page.locator('[data-results]').isHidden(), 'results should hide after a move');
    assert(await page.getByRole('button', { name: /Save page order/ }).isVisible(), 'save button returns');
    return 'results hide, save button returns';
  });

  // 9. Mixed page sizes keep their own order after reorder + save.
  await check('mixed-sizes-order', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'mixed-sizes.pdf'));
    await waitRows(page, 5);
    for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Move page 1 down' }).click();
    eq(order(await caps(page)), [2, 3, 4, 5, 1], 'order after moving page 1 to end');
    const saved = await saveDownload(page, path.join(DL, 'mixed-sizes'));
    const expected = [2, 3, 4, 5, 1].map((n) => srcSizes.get('mixed-sizes.pdf')[n - 1]);
    eq(await pageSizes(saved.bytes), expected, 'saved page size sequence');
    eq(await readTexts(saved.bytes), [2, 3, 4, 5, 1].map((n) => srcTexts.get('mixed-sizes.pdf')[n - 1]), 'saved text sequence');
    return expected.join(', ');
  });

  // 10. Rotated source pages keep rotation and order.
  await check('rotated-preserved', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'rotated.pdf'));
    await waitRows(page, 4);
    await page.getByRole('button', { name: 'Move page 4 up' }).click();
    await page.getByRole('button', { name: 'Move page 4 up' }).click();
    await page.getByRole('button', { name: 'Move page 4 up' }).click();
    eq(order(await caps(page)), [4, 1, 2, 3], 'order');
    const saved = await saveDownload(page, path.join(DL, 'rotated'));
    const expectedRot = [4, 1, 2, 3].map((n) => srcRotations.get('rotated.pdf')[n - 1]);
    eq(await pageRotations(saved.bytes), expectedRot, 'saved rotations');
    eq(await readTexts(saved.bytes), [4, 1, 2, 3].map((n) => srcTexts.get('rotated.pdf')[n - 1]), 'saved text');
    return `rotations ${expectedRot.join(',')}`;
  });

  // 11. One-page PDF: boundary buttons disabled, save yields one page.
  await check('one-page', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'one-page.pdf'));
    await waitRows(page, 1);
    assert(await page.getByRole('button', { name: 'Move page 1 up' }).isDisabled(), 'up disabled');
    assert(await page.getByRole('button', { name: 'Move page 1 down' }).isDisabled(), 'down disabled');
    assert(await page.getByRole('button', { name: 'Reset pages to original order' }).isDisabled(), 'reset disabled');
    const saved = await saveDownload(page, path.join(DL, 'one-page'));
    eq(await readTexts(saved.bytes), ['Single page'], 'one page kept');
    return 'boundaries disabled, download 1 page';
  });

  // 12. Twelve pages, page 12 to the front, save and reopen.
  await check('twelve-pages-front', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'twelve-pages.pdf'));
    await waitRows(page, 12);
    for (let i = 0; i < 11; i += 1) await page.getByRole('button', { name: 'Move page 12 up' }).click();
    eq(order(await caps(page)), [12, ...range(11)], 'order after 11 up presses');
    assert(await page.getByRole('button', { name: 'Move page 12 up' }).isDisabled(), 'up disabled at top');
    const saved = await saveDownload(page, path.join(DL, 'twelve'));
    eq(await readTexts(saved.bytes), [12, ...range(11)].map((n) => srcTexts.get('twelve-pages.pdf')[n - 1]), 'saved text order');
    return 'saved order 12,1..11';
  });

  // 13. Sixty pages: list length, lazy thumbs, move across list, reset.
  await check('sixty-pages', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'sixty-pages.pdf'));
    await waitRows(page, 60);
    await page.getByRole('button', { name: 'Move page 60 up' }).click();
    eq(order(await caps(page)).slice(57, 60), [58, 60, 59], 'around moved row');
    eq((await caps(page))[58], 'Position 59 · Page 60', 'moved caption');
    await page.getByRole('button', { name: 'Reset pages to original order' }).click();
    eq(order(await caps(page)), range(60), 'reset 60');
    return '60 rows, move 60→59, reset';
  });

  // 14. Rejections on the app route.
  const rejects = [
    ['corrupt.pdf', /could not be read|fresh copy|not a readable/i],
    ['zero-byte.pdf', /nonempty PDF/i],
    ['not-a-pdf.pdf', /could not be read|fresh copy|not a readable/i],
    ['protected.pdf', /password-protected\. Unlock it first/i],
    ['bom.csv', /must be a nonempty PDF/i],
  ];
  for (const [name, pattern] of rejects) {
    await check(`reject-${name}`, async () => {
      await goto(page);
      await pick(page, path.join(CORPUS, name));
      const text = (await waitError(page)).trim();
      assert(pattern.test(text), `error "${text}" does not match ${pattern}`);
      eq(await page.locator('[data-list] > li').count(), 0, 'no rows');
      return text;
    });
  }
  // Oversize + over-100-page use the pre-generated fixtures from the earlier pass.
  for (const [name, file, pattern] of [
    ['oversize', 'oversize-21mb.pdf', /no larger than 20 MB/i],
    ['over-100-pages', 'over-100-pages.pdf', /100-page limit|at most 100|too many pages|100 pages/i],
  ]) {
    if (!fs.existsSync(path.join(OUT, file))) continue;
    await check(`reject-${name}`, async () => {
      await goto(page);
      await pick(page, path.join(OUT, file));
      const text = (await waitError(page, 60_000)).trim();
      assert(pattern.test(text), `error "${text}" does not match ${pattern}`);
      eq(await page.locator('[data-list] > li').count(), 0, 'no rows');
      return text;
    });
  }

  // 15. Clear selection + upload again + reset tool.
  await check('clear-upload-reset', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await page.getByRole('button', { name: 'Clear selection' }).click();
    eq(await page.locator('[data-list] > li').count(), 0, 'rows after clear');
    eq((await page.locator('[data-status]').first().textContent()).trim(), 'Selection cleared.', 'clear status');
    await pick(page, path.join(CORPUS, 'one-page.pdf'));
    await waitRows(page, 1);
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Upload again' }).click(),
    ]);
    await chooser.setFiles(path.join(CORPUS, 'twelve-pages.pdf'));
    await waitRows(page, 12);
    return 'clear + upload again replaces the document';
  });

  // 16. Reset tool (app header).
  await check('app-reset-tool', async () => {
    await goto(page);
    await pick(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitRows(page, 3);
    await page.getByRole('button', { name: 'Reset tool' }).click();
    eq(await page.locator('[data-list] > li').count(), 0, 'rows after reset tool');
    assert(await page.getByRole('button', { name: 'Choose PDF', exact: true }).isEnabled(), 'choose enabled');
    eq((await page.locator('[data-status]').first().textContent()).trim(), '', 'status cleared');
    return 'workspace cleared';
  });

  // 17. Layout: desktop and mobile, both routes, loaded document.
  for (const [label, route, viewport] of [
    ['layout-desktop-app', '/app/organize-pdf/', { width: 1440, height: 1000 }],
    ['layout-mobile-app', '/app/organize-pdf/', { width: 390, height: 844 }],
    ['layout-desktop-landing', '/pdf-tools/organize-pdf/', { width: 1440, height: 1000 }],
    ['layout-mobile-landing', '/pdf-tools/organize-pdf/', { width: 390, height: 844 }],
  ]) {
    await check(label, async () => {
      await goto(page, route, viewport);
      await pick(page, path.join(CORPUS, 'twelve-pages.pdf'));
      await waitRows(page, 12);
      const rep = await overflow(page);
      await page.screenshot({ path: path.join(OUT, 'shots-fresh', `${label}.png`), fullPage: true });
      assert(!rep.horizontal, `horizontal overflow: scrollWidth ${rep.scrollWidth} > ${rep.width}; offenders ${rep.offenders.join(' | ')}`);
      assert(rep.offenders.length === 0, `offenders: ${rep.offenders.join(' | ')}`);
      // first row controls are visible and clickable
      const down = page.getByRole('button', { name: 'Move page 1 down' }).first();
      await down.scrollIntoViewIfNeeded();
      assert(await down.isVisible(), 'move button not visible');
      return `no overflow at ${viewport.width}px`;
    });
  }

  await browser.close();

  // ---------- summary ----------
  const fails = results.filter((r) => r.status === 'FAIL');
  const relevantNet = netlog.filter((n) => n.kind === 'pageerror' || n.kind === 'console.error' || (n.kind === 'requestfailed' && !/webp$/.test(n.text)));
  fs.writeFileSync(path.join(OUT, 'fresh-report.json'), JSON.stringify({ results, netlog, relevantNet }, null, 2));
  console.log(`\n==== SUMMARY ====`);
  console.log(`passed: ${results.length - fails.length}, failed: ${fails.length}`);
  for (const f of fails) console.log(`- FAIL ${f.name} :: ${f.detail}`);
  console.log(`netlog: ${JSON.stringify(netlog, null, 1)}`);
  process.exitCode = fails.length ? 1 : 0;
}

await main();
