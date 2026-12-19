import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/txt-to-pdf';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const DOWNLOADS = path.join(OUT, 'downloads');
await mkdir(DOWNLOADS, { recursive: true });

const report = [];
const record = (entry) => {
  report.push(entry);
  const tag = entry.ok ? 'OK  ' : 'FAIL';
  console.log(`${tag} ${entry.id}${entry.detail ? ` :: ${entry.detail}` : ''}`);
};

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const numPages = doc.numPages;
  const pages = [];
  for (let i = 1; i <= numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });
    pages.push({
      width: Math.round(viewport.width * 100) / 100,
      height: Math.round(viewport.height * 100) / 100,
      text: content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '),
    });
  }
  await task.destroy();
  return { numPages, pages };
}

const squash = (value) => value.replace(/\s+/g, '');

async function newPage(browser, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const log = { console: [], pageerror: [], failed: [] };
  page.on('console', (msg) => { if (msg.type() === 'error') log.console.push(msg.text()); });
  page.on('pageerror', (err) => log.pageerror.push(err.message));
  page.on('requestfailed', (req) => log.failed.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
  return { context, page, log };
}

async function selectFile(page, name, buffer, mime = 'text/plain') {
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: mime, buffer });
}

async function waitForOutcome(page, timeout = 120_000) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-error]')?.textContent?.trim();
    const groupErr = document.querySelector('[data-group-error]')?.textContent?.trim();
    const link = document.querySelector('[data-results] a[download]');
    return Boolean(err || groupErr || link);
  }, null, { timeout });
}

async function grabDownload(page, saveAs) {
  const link = page.locator('[data-results] a[download]').first();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const suggested = download.suggestedFilename();
  const filePath = await download.path();
  const bytes = await readFile(filePath);
  if (saveAs) await writeFile(path.join(DOWNLOADS, saveAs), bytes);
  return { suggested, bytes };
}

async function runScenario(browser, scenario) {
  const { context, page, log } = await newPage(browser, scenario.viewport ?? { width: 1440, height: 1000 });
  const entry = { id: scenario.id, ok: true, notes: [] };
  try {
    await page.goto(BASE + (scenario.route ?? '/app/txt-to-pdf/'), { waitUntil: 'load' });
    const buffer = scenario.content !== undefined ? Buffer.from(scenario.content) : await readFile(path.join(CORPUS, scenario.file));
    await selectFile(page, scenario.name, buffer, scenario.mime);
    const groupError = (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '';
    if (scenario.expectSelectionError) {
      entry.notes.push(`selection error: ${groupError}`);
      if (!groupError) { entry.ok = false; entry.notes.push('EXPECTED selection error but none appeared'); }
      if (await page.locator('[data-results] a[download]').count()) { entry.ok = false; entry.notes.push('download appeared despite invalid selection'); }
      return entry;
    }
    if (groupError) { entry.ok = false; entry.notes.push(`unexpected selection error: ${groupError}`); }
    await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
    await waitForOutcome(page);
    const error = (await page.locator('[data-error]').first().textContent())?.trim() ?? '';
    entry.error = error;
    const links = await page.locator('[data-results] a[download]').count();
    if (error) {
      entry.notes.push(`convert error: ${error}`);
      if (links) { entry.ok = false; entry.notes.push('error shown but download link also present'); }
      if (scenario.expectError && !error.includes(scenario.expectError)) { entry.ok = false; entry.notes.push(`expected error containing "${scenario.expectError}"`); }
      if (!scenario.expectError && !scenario.allowError) entry.ok = false;
    } else {
      const { suggested, bytes } = await grabDownload(page, scenario.id + '.pdf');
      entry.download = { suggested, size: bytes.length };
      const pdf = await readPdf(bytes);
      entry.pdf = { numPages: pdf.numPages, first: pdf.pages[0] && { width: pdf.pages[0].width, height: pdf.pages[0].height } };
      const allText = pdf.pages.map((p) => p.text).join('\n');
      const source = scenario.content !== undefined
        ? (Buffer.isBuffer(scenario.content) ? scenario.content.toString('utf8') : scenario.content)
        : buffer.toString('utf8');
      const expected = source.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
      const intact = squash(allText) === squash(expected);
      entry.textIntact = intact;
      entry.extracted = allText.slice(0, 300);
      if (!intact) {
        entry.ok = false;
        entry.notes.push(`TEXT MISMATCH: extracted ${JSON.stringify(squash(allText).slice(0, 200))} vs source ${JSON.stringify(squash(expected).slice(0, 200))}`);
      }
      if (scenario.expectPages !== undefined && pdf.numPages !== scenario.expectPages) {
        entry.ok = false;
        entry.notes.push(`expected ${scenario.expectPages} pages, got ${pdf.numPages}`);
      }
      if (pdf.pages.some((p) => p.width !== 612 || p.height !== 792)) {
        entry.ok = false;
        entry.notes.push(`unexpected page size ${JSON.stringify(pdf.pages.map((p) => [p.width, p.height]))}`);
      }
    }
    if (log.console.length) { entry.ok = false; entry.notes.push(`console errors: ${log.console.join(' | ')}`); }
    if (log.pageerror.length) { entry.ok = false; entry.notes.push(`pageerrors: ${log.pageerror.join(' | ')}`); }
    if (log.failed.length) { entry.ok = false; entry.notes.push(`failed requests: ${log.failed.join(' | ')}`); }
  } catch (cause) {
    entry.ok = false;
    entry.notes.push(`EXCEPTION ${cause.message}`);
    if (log.console.length) entry.notes.push(`console: ${log.console.join(' | ')}`);
    if (log.pageerror.length) entry.notes.push(`pageerror: ${log.pageerror.join(' | ')}`);
    if (log.failed.length) entry.notes.push(`failed: ${log.failed.join(' | ')}`);
  } finally {
    await context.close();
  }
  entry.detail = entry.notes.join(' ; ');
  record(entry);
  return entry;
}

const browser = await chromium.launch();

const scenarios = [
  { id: 'app-simple', route: '/app/txt-to-pdf/', name: 'hello.txt', content: 'Hello world\nSecond line with café.\n' },
  { id: 'landing-simple', route: '/pdf-tools/txt-to-pdf/', name: 'hello.txt', content: 'Hello world\nSecond line with café.\n' },
  { id: 'uppercase-ext', route: '/app/txt-to-pdf/', name: 'NOTES.TXT', content: 'Upper extension\n' },
  { id: 'complex-md', file: 'complex.md', name: 'complex-md.txt' },
  { id: 'rich-html', file: 'rich.html', name: 'rich-html.txt', allowError: true },
  { id: 'unicode-txt', file: 'unicode.txt', name: 'unicode.txt', allowError: true },
  { id: 'unicode-csv', file: 'unicode.csv', name: 'unicode-csv.txt', allowError: true },
  { id: 'bom-csv', file: 'bom.csv', name: 'bom.txt' },
  { id: 'quoted-multiline-csv', file: 'quoted-multiline.csv', name: 'quoted-multiline.txt' },
  { id: 'ragged-csv', file: 'ragged.csv', name: 'ragged.txt' },
  { id: 'semicolon-csv', file: 'semicolon.csv', name: 'semicolon.txt' },
  { id: 'wide-200-csv', file: 'wide-200.csv', name: 'wide-200.txt' },
  { id: 'empty-csv', file: 'empty.csv', name: 'empty.csv.txt', expectSelectionError: true },
  { id: 'simple-3p-pdf', file: 'simple-3p.pdf', name: 'simple-3p.pdf', mime: 'application/pdf', expectSelectionError: true },
  { id: 'corrupt-pdf', file: 'corrupt.pdf', name: 'corrupt.pdf', mime: 'application/pdf', expectSelectionError: true },
  { id: 'zero-byte-pdf', file: 'zero-byte.pdf', name: 'zero-byte.pdf', mime: 'application/pdf', expectSelectionError: true },
  { id: 'protected-pdf', file: 'protected.pdf', name: 'protected.pdf', mime: 'application/pdf', expectSelectionError: true },
  { id: 'pdf-bytes-as-txt', file: 'simple-3p.pdf', name: 'simple-3p.txt', expectError: 'valid UTF-8' },
  { id: 'protected-as-txt', file: 'protected.pdf', name: 'protected.txt', expectError: 'valid UTF-8' },
  { id: 'corrupt-as-txt', file: 'corrupt.pdf', name: 'corrupt.txt', expectError: 'valid UTF-8' },
  { id: 'zero-byte-as-txt', file: 'zero-byte.pdf', name: 'zero-byte.txt', expectSelectionError: true },
  { id: 'not-a-pdf-as-txt', file: 'not-a-pdf.pdf', name: 'not-a-pdf.txt' },
  { id: 'empty-txt', name: 'empty.txt', content: '', expectSelectionError: true },
  { id: 'whitespace-only', name: 'blank.txt', content: '  \n\t\n ', expectError: 'valid UTF-8' },
  { id: 'control-chars', name: 'control.txt', content: 'first\x01second\n', expectError: 'valid UTF-8' },
  { id: 'invalid-utf8', name: 'bad-utf8.txt', content: Buffer.from([0x41, 0xff, 0xfe, 0x42]), expectError: 'valid UTF-8' },
  { id: 'crlf', name: 'crlf.txt', content: 'alpha\r\nbeta\r\ngamma\r\n', expectPages: 1 },
  { id: 'long-line', name: 'long-line.txt', content: ('lorem ipsum dolor sit amet '.repeat(200)).trimEnd() },
  { id: 'ten-k-lines', name: 'ten-k-lines.txt', content: Array.from({ length: 10_000 }, (_, i) => `Line ${i + 1}`).join('\n'), expectError: '50 PDF pages' },
  { id: 'exact-2400-lines', name: 'exact-2400.txt', content: Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n'), expectPages: 50 },
  { id: 'exact-256k', name: 'exact-256k.txt', content: 'a'.repeat(262_144), expectError: '50 PDF pages' },
  { id: 'over-256k', name: 'over-256k.txt', content: 'a'.repeat(262_145), expectSelectionError: true },
];

for (const scenario of scenarios) {
  await runScenario(browser, scenario);
}

// ---------- controls ----------
async function controlTests() {
  const { context, page, log } = await newPage(browser, { width: 1440, height: 1000 });
  const entry = { id: 'controls', ok: true, notes: [] };
  try {
    await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
    await selectFile(page, 'one.txt', Buffer.from('one\ntwo\n'));
    entry.notes.push(`selected rows: ${await page.locator('[data-files] li').count()}`);
    await page.getByRole('button', { name: 'Clear selection' }).click();
    entry.notes.push(`after clear rows: ${await page.locator('[data-files] li').count()} selectionHidden=${await page.locator('[data-selection]').first().isHidden()}`);
    await selectFile(page, 'one.txt', Buffer.from('one\ntwo\n'));
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Upload again' }).click();
    await (await chooser).setFiles({ name: 'two.txt', mimeType: 'text/plain', buffer: Buffer.from('two\n') });
    entry.notes.push(`after upload again rows: ${JSON.stringify(await page.locator('[data-files] li').allTextContents())}`);
    await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
    await waitForOutcome(page);
    entry.notes.push(`download links: ${await page.locator('[data-results] a[download]').count()} zip visible: ${await page.locator('.result-zip').isVisible()}`);
    await page.getByRole('button', { name: 'Start over' }).click();
    entry.notes.push(`after start over resultHidden=${await page.locator('[data-results]').isHidden()} rows=${await page.locator('[data-files] li').count()}`);
    await selectFile(page, 'one.txt', Buffer.from('one\n'));
    await page.locator('[data-app-reset]').click();
    entry.notes.push(`after reset rows=${await page.locator('[data-files] li').count()} resultHidden=${await page.locator('[data-results]').isHidden()}`);
    if (log.console.length) { entry.ok = false; entry.notes.push(`console: ${log.console.join(' | ')}`); }
    if (log.pageerror.length) { entry.ok = false; entry.notes.push(`pageerror: ${log.pageerror.join(' | ')}`); }
    if (log.failed.length) { entry.ok = false; entry.notes.push(`failed: ${log.failed.join(' | ')}`); }
  } catch (cause) {
    entry.ok = false;
    entry.notes.push(`EXCEPTION ${cause.message}`);
  } finally {
    await context.close();
  }
  entry.detail = entry.notes.join(' ; ');
  record(entry);
}
await controlTests();

// ---------- drag & drop and paste ----------
async function dropAndPaste() {
  const { context, page, log } = await newPage(browser, { width: 1440, height: 1000 });
  const entry = { id: 'drop-paste', ok: true, notes: [] };
  try {
    await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
    await page.evaluate(() => {
      const zone = document.querySelector('[data-drop-zone]');
      const dt = new DataTransfer();
      dt.items.add(new File(['dropped line one\ndropped line two\n'], 'dropped.txt', { type: 'text/plain' }));
      zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await page.waitForFunction(() => document.querySelectorAll('[data-files] li').length > 0, null, { timeout: 5000 }).catch(() => {});
    entry.notes.push(`after drop rows: ${JSON.stringify(await page.locator('[data-files] li').allTextContents())}`);
    await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
    await waitForOutcome(page);
    entry.notes.push(`drop result links: ${await page.locator('[data-results] a[download]').count()}`);
    await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
    const textInputs = await page.locator('textarea, input[type=text], [contenteditable=true]').count();
    entry.notes.push(`text inputs on page: ${textInputs}`);
    await page.evaluate(() => {
      const zone = document.querySelector('[data-drop-zone]');
      const dt = new DataTransfer();
      dt.setData('text/plain', 'pasted plain text');
      zone.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
      document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
    });
    await page.waitForTimeout(500);
    entry.notes.push(`after paste rows: ${await page.locator('[data-files] li').count()}`);
    if (log.console.length) { entry.ok = false; entry.notes.push(`console: ${log.console.join(' | ')}`); }
    if (log.pageerror.length) { entry.ok = false; entry.notes.push(`pageerror: ${log.pageerror.join(' | ')}`); }
    if (log.failed.length) { entry.ok = false; entry.notes.push(`failed: ${log.failed.join(' | ')}`); }
  } catch (cause) {
    entry.ok = false;
    entry.notes.push(`EXCEPTION ${cause.message}`);
  } finally {
    await context.close();
  }
  entry.detail = entry.notes.join(' ; ');
  record(entry);
}
await dropAndPaste();

// ---------- layout ----------
async function layoutTests() {
  for (const route of ['/pdf-tools/txt-to-pdf/', '/app/txt-to-pdf/']) {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const { context, page, log } = await newPage(browser, viewport);
      const entry = { id: `layout ${route} ${viewport.width}x${viewport.height}`, ok: true, notes: [] };
      try {
        await page.goto(BASE + route, { waitUntil: 'load' });
        await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
        const empty = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
        entry.notes.push(`empty: scrollWidth=${empty.scroll} innerWidth=${empty.inner}`);
        if (empty.scroll > empty.inner + 1) { entry.ok = false; entry.notes.push('horizontal overflow on empty state'); }
        await selectFile(page, 'layout.txt', Buffer.from('Layout check\nSecond line\n'));
        const selected = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
        entry.notes.push(`selected: scrollWidth=${selected.scroll} innerWidth=${selected.inner}`);
        if (selected.scroll > selected.inner + 1) { entry.ok = false; entry.notes.push('horizontal overflow in selected state'); }
        await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
        await waitForOutcome(page);
        const result = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
        entry.notes.push(`result: scrollWidth=${result.scroll} innerWidth=${result.inner}`);
        if (result.scroll > result.inner + 1) { entry.ok = false; entry.notes.push('horizontal overflow in result state'); }
        if (log.console.length) { entry.ok = false; entry.notes.push(`console: ${log.console.join(' | ')}`); }
        if (log.pageerror.length) { entry.ok = false; entry.notes.push(`pageerror: ${log.pageerror.join(' | ')}`); }
        if (log.failed.length) { entry.ok = false; entry.notes.push(`failed: ${log.failed.join(' | ')}`); }
      } catch (cause) {
        entry.ok = false;
        entry.notes.push(`EXCEPTION ${cause.message}`);
      } finally {
        await context.close();
      }
      entry.detail = entry.notes.join(' ; ');
      record(entry);
    }
  }
}
await layoutTests();

await browser.close();
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
const failures = report.filter((entry) => !entry.ok);
console.log(`\n${report.length} checks, ${failures.length} failures`);
for (const failure of failures) console.log(`FAIL ${failure.id} :: ${failure.detail}`);
