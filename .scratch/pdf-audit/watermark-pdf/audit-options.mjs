// Options + validation audit for watermark-pdf: text variants (short, 80 chars,
// unicode, empty, control chars, unsupported glyphs, over-length), opacity
// extremes, preview overlay behaviour, result note/filename, and the
// unsupported-feature inventory (image watermark, rotation, position, scale,
// page ranges). Each accepted run is downloaded and verified with pdfjs.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  APP, CORPUS, DL, OUT, ensureDirs, launch, open, upload, waitForFileState,
  setText, setOpacity, run, downloadFirst, verifyWatermark,
} from './lib.mjs';

await ensureDirs();
const FIXTURES = path.join(OUT, 'fixtures');
await mkdir(FIXTURES, { recursive: true });
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 101; i += 1) doc.addPage([612, 792]).drawText(`Bulk page ${i}`, { x: 40, y: 700, size: 14, font });
  await writeFile(path.join(FIXTURES, 'too-many-pages.pdf'), await doc.save());
}

const browser = await launch();
const results = [];
const allLogs = [];
async function record(name, expected, page, fn) {
  const logs = [];
  const row = { case: name, expected, logs };
  try {
    Object.assign(row, await fn(page, logs));
  } catch (error) {
    row.actual = `threw: ${error.message.split('\n')[0]}`;
  }
  row.ok = typeof expected === 'function' ? expected(row) : row.actual === expected;
  allLogs.push(...logs);
  results.push(row);
  console.log(`${row.ok ? 'OK  ' : 'FAIL'} ${name}: expected=${typeof expected === 'string' ? expected : 'custom'} actual=${JSON.stringify(row.actual).slice(0, 200)}${row.verify ? ` verify=${row.verify.ok ? 'ok' : JSON.stringify(row.verify.problems).slice(0, 300)}` : ''}${row.extra ? ` extra=${JSON.stringify(row.extra).slice(0, 300)}` : ''}${logs.length ? ` LOGS=${JSON.stringify(logs).slice(0, 300)}` : ''}`);
}

async function freshPage(logs) {
  return open(browser, { logs });
}

// 1. Short text, default opacity, result note + filename.
{
  const page = await freshPage();
  await record('short-text-DRAFT', 'result', page, async () => {
    await upload(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitForFileState(page);
    await setText(page, 'DRAFT');
    const outcome = await run(page);
    const saved = outcome.outcome === 'result' ? await downloadFirst(page, path.join(DL, 'options-short.pdf')) : null;
    const verify = saved ? await verifyWatermark({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: saved.path, text: 'DRAFT', expectedOpacity: 0.3 }) : null;
    return { actual: outcome.outcome, message: outcome.error, note: outcome.notes?.[0], download: saved?.suggested, verify };
  });
  await page.close();
}

// 2. Exactly 80 characters.
{
  const text80 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 abcdefghijklmnopqrstuvwxyz DRAFT-MARK-80!'.padEnd(80, 'X');
  if (text80.length !== 80) throw new Error('fixture text not 80 chars');
  const page = await freshPage();
  await record('80-char-text', 'result', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await setText(page, text80);
    const counter = await page.locator('[data-stamp-counter]').textContent();
    const preview = await page.evaluate(() => {
      const paper = document.querySelector('[data-generic-preview] .preview-paper');
      const label = paper?.querySelector('svg text, svg g');
      return paper && label ? { paperWidth: Number(paper.dataset.width), length: label.getComputedTextLength() } : null;
    });
    const outcome = await run(page);
    const saved = outcome.outcome === 'result' ? await downloadFirst(page, path.join(DL, 'options-80.pdf')) : null;
    const verify = saved ? await verifyWatermark({ inputFile: path.join(CORPUS, 'one-page.pdf'), outputFile: saved.path, text: text80 }) : null;
    return { actual: outcome.outcome, message: outcome.error, counter, preview, verify };
  });
  await page.close();
}

// 3. Supported unicode (accented, curly quotes, en dash, euro).
{
  const unicode = 'Café – “DRAFT” ü €';
  const page = await freshPage();
  await record('unicode-supported', 'result', page, async () => {
    await upload(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitForFileState(page);
    await setText(page, unicode);
    const fieldError = await page.evaluate(() => document.querySelector('[data-option-error]')?.textContent?.trim() ?? '');
    const outcome = await run(page);
    const saved = outcome.outcome === 'result' ? await downloadFirst(page, path.join(DL, 'options-unicode.pdf')) : null;
    const verify = saved ? await verifyWatermark({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: saved.path, text: unicode }) : null;
    return { actual: outcome.outcome, message: outcome.error, fieldError, verify };
  });
  await page.close();
}

// 4. Unsupported glyphs: inline message, processor error, text preserved.
{
  const page = await freshPage();
  await record('unicode-unsupported', 'error', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await setText(page, 'DRAFT ✓ 中文');
    const fieldError = await page.evaluate(() => document.querySelector('[data-option-error]')?.textContent?.trim() ?? '');
    const outcome = await run(page);
    const value = await page.locator('input[name=text]').inputValue();
    return { actual: outcome.outcome, message: outcome.error, fieldError, valuePreserved: value === 'DRAFT ✓ 中文' };
  });
  await page.close();
}

// 5. 81 characters set programmatically (bypasses maxlength).
{
  const over = 'A'.repeat(81);
  const page = await freshPage();
  await record('81-chars-programmatic', 'error', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await page.locator('input[name=text]').evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, over);
    const counter = await page.locator('[data-stamp-counter]').textContent();
    const fieldError = await page.evaluate(() => document.querySelector('[data-option-error]')?.textContent?.trim() ?? '');
    const outcome = await run(page);
    return { actual: outcome.outcome, message: outcome.error, counter, fieldError };
  });
  await page.close();
}

// 6. Control character / line break set programmatically.
{
  const page = await freshPage();
  await record('control-char-0x01', 'error', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await page.locator('input[name=text]').evaluate((el) => {
      el.value = 'AB\u0001CD';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const fieldError = await page.evaluate(() => document.querySelector('[data-option-error]')?.textContent?.trim() ?? '');
    const outcome = await run(page);
    return { actual: outcome.outcome, message: outcome.error, fieldError };
  });
  await page.close();
}

// 7. Empty and whitespace-only: run stays disabled, no result.
{
  const page = await freshPage();
  await record('empty-text', 'run-disabled', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await setText(page, '');
    const empty = await run(page);
    await setText(page, '   ');
    const spaces = await run(page);
    const validity = await page.evaluate(() => ({ valid: document.querySelector('form')?.checkValidity(), invalid: document.querySelector('input[name=text]')?.matches(':invalid') }));
    return { actual: empty.outcome === 'run-disabled' && spaces.outcome === 'run-disabled' ? 'run-disabled' : `empty=${empty.outcome} spaces=${spaces.outcome}`, validity };
  });
  await page.close();
}

// 8. Enter key in empty required field: no processing.
{
  const page = await freshPage();
  await record('empty-enter-noop', 'no-result', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await page.locator('input[name=text]').press('Enter');
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => ({
      resultsHidden: document.querySelector('[data-results]')?.hidden,
      error: document.querySelector('[data-error]')?.textContent?.trim(),
      invalid: document.querySelector('input[name=text]')?.matches(':invalid'),
    }));
    return { actual: state.resultsHidden === true && !state.error ? 'no-result' : JSON.stringify(state), extra: state };
  });
  await page.close();
}

// 9. Opacity extremes 1% and 100%.
for (const opacity of [1, 100]) {
  const page = await freshPage();
  await record(`opacity-${opacity}`, 'result', page, async () => {
    await upload(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitForFileState(page);
    await setText(page, 'OPACITY');
    await setOpacity(page, opacity);
    const previewOpacity = await page.evaluate(() => getComputedStyle(document.querySelector('[data-watermark-preview] text, [data-watermark-preview] g') ?? document.body).opacity);
    const outcome = await run(page);
    const saved = outcome.outcome === 'result' ? await downloadFirst(page, path.join(DL, `options-opacity-${opacity}.pdf`)) : null;
    const verify = saved ? await verifyWatermark({ inputFile: path.join(CORPUS, 'simple-3p.pdf'), outputFile: saved.path, text: 'OPACITY', expectedOpacity: opacity / 100 }) : null;
    return { actual: outcome.outcome, message: outcome.error, previewOpacity, verify };
  });
  await page.close();
}

// 10. Preview overlay: appears per page, diagonal, updates opacity, clears, auto-fits 80 chars.
{
  const page = await freshPage();
  await record('preview-overlay', 'ok', page, async () => {
    await upload(page, path.join(CORPUS, 'simple-3p.pdf'));
    await waitForFileState(page);
    await setText(page, 'DRAFT');
    await page.waitForTimeout(300);
    const painted = await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] .preview-paper')].map((p) => {
      const label = p.querySelector('[data-watermark-preview] text, [data-watermark-preview] g');
      return { page: p.dataset.pageNumber, text: label?.textContent, transform: label?.getAttribute('transform'), fill: label?.getAttribute('fill'), paper: [p.dataset.width, p.dataset.height] };
    }));
    await setOpacity(page, 75);
    const opacityVar = await page.evaluate(() => document.querySelector('form[data-slug]')?.style.getPropertyValue('--watermark-opacity'));
    await setText(page, '');
    await page.waitForTimeout(300);
    const afterClear = await page.evaluate(() => document.querySelectorAll('[data-generic-preview] .preview-paper svg').length);
    await setText(page, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 abcdefghijklmnopqrstuvwxyz DRAFT-MARK-80!'.padEnd(80, 'X'));
    await page.waitForTimeout(300);
    const longFit = await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] .preview-paper')].map((p) => {
      const label = p.querySelector('[data-watermark-preview] text, [data-watermark-preview] g');
      return label ? { paperWidth: Number(p.dataset.width), length: label.getComputedTextLength() } : null;
    }));
    const allPageOverlay = painted.length === 3 && painted.every((p) => p.text === 'DRAFT');
    const diagonal = painted.every((p) => /rotate\(-30\)/.test(p.transform ?? ''));
    const fits = longFit.every((p) => p && p.length <= p.paperWidth);
    const actual = allPageOverlay && diagonal && afterClear === 0 && fits && opacityVar === '0.75' ? 'ok' : 'bad';
    return { actual, extra: { painted: painted.length, diagonal, afterClear, fits, opacityVar, longFit } };
  });
  await page.close();
}

// 11. Too many pages (101 > 100 limit).
{
  const page = await freshPage();
  await record('too-many-pages', 'reject', page, async () => {
    await upload(page, path.join(FIXTURES, 'too-many-pages.pdf'));
    await waitForFileState(page);
    await setText(page, 'DRAFT');
    const outcome = await run(page);
    return { actual: outcome.outcome === 'result' ? 'result' : 'reject', message: outcome.error };
  });
  await page.close();
}

// 12. Unsupported-feature inventory: no image watermark, rotation, position, scale or page-range controls.
{
  const page = await freshPage();
  await record('unsupported-feature-inventory', 'text+opacity-only', page, async () => {
    const inventory = await page.evaluate(() => {
      const names = [...document.querySelectorAll('form [name]')].map((el) => el.getAttribute('name'));
      const fileAccept = document.querySelector('input[type=file]')?.getAttribute('accept');
      return {
        fieldNames: [...new Set(names)].sort(),
        fileAccept,
        hasImageWatermark: Boolean(document.querySelector('input[type=file][accept*="image"], input[name*="logo"], input[name*="image"]')),
        hasPageRange: names.some((n) => /pages|range|page-from|page-to/i.test(n ?? '')),
      };
    });
    const onlyTextOpacity = JSON.stringify(inventory.fieldNames) === JSON.stringify(['opacity', 'text']);
    return { actual: onlyTextOpacity && !inventory.hasImageWatermark && !inventory.hasPageRange ? 'text+opacity-only' : JSON.stringify(inventory), extra: inventory };
  });
  await page.close();
}

// 13. Landing route: one full run.
{
  const page = await open(browser, { route: '/pdf-tools/watermark-pdf/' });
  await record('landing-route-run', 'result', page, async () => {
    await upload(page, path.join(CORPUS, 'one-page.pdf'));
    await waitForFileState(page);
    await setText(page, 'LANDING');
    const outcome = await run(page);
    const saved = outcome.outcome === 'result' ? await downloadFirst(page, path.join(DL, 'options-landing.pdf')) : null;
    const verify = saved ? await verifyWatermark({ inputFile: path.join(CORPUS, 'one-page.pdf'), outputFile: saved.path, text: 'LANDING' }) : null;
    return { actual: outcome.outcome, message: outcome.error, verify };
  });
  await page.close();
}

await browser.close();
await writeFile(path.join(OUT, 'options-report.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\nOPTIONS: ${results.length - failed.length}/${results.length} ok`);
if (allLogs.length) console.log('LOGS', JSON.stringify(allLogs).slice(0, 3000));
