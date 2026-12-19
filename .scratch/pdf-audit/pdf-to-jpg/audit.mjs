// Throwaway audit for the pdf-to-jpg tool. Run: node audit.mjs <phase>
// phase: behavior | ranges | layout | all
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-to-jpg');
const DL = path.join(OUT, 'downloads');
const SHOTS = path.join(OUT, 'shots');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4361';
fs.mkdirSync(DL, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const report = [];
const record = (entry) => { report.push(entry); fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2)); };

function jpegInfo(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return { magic: false };
  let i = 2;
  while (i < buf.length - 8) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { magic: true, height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), marker: marker.toString(16) };
    }
    i += 2 + len;
  }
  return { magic: true, width: null, height: null };
}

function zipEntries(buf) {
  const entries = [];
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const method = buf.readUInt16LE(i + 8);
    const size = buf.readUInt32LE(i + 18);
    const nameLen = buf.readUInt16LE(i + 26);
    const extraLen = buf.readUInt16LE(i + 28);
    const name = buf.subarray(i + 30, i + 30 + nameLen).toString('utf8');
    const start = i + 30 + nameLen + extraLen;
    entries.push({ name, method, data: buf.subarray(start, start + size) });
    i = start + size;
  }
  const eocd = buf.length - 22;
  const declared = buf.readUInt16LE(eocd + 10);
  return { entries, declared };
}

function parsePageOrder(raw, total) {
  const pages = new Set();
  for (const value of raw.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(value.trim());
    const first = Number(match?.[1]);
    const last = Number(match?.[2] ?? match?.[1]);
    if (!match || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)
      || first < 1 || last > total || last < first) return null;
    for (let page = first; page <= last; page += 1) pages.add(page);
  }
  return [...pages];
}

async function expectedDims(filePath) {
  const doc = await PDFDocument.load(fs.readFileSync(filePath), { ignoreEncryption: true });
  return doc.getPages().map((pg) => {
    const angle = ((pg.getRotation().angle % 360) + 360) % 360;
    let w = pg.getWidth();
    let h = pg.getHeight();
    if (angle === 90 || angle === 270) [w, h] = [h, w];
    const scale = Math.min(2, 4000 / Math.max(w, h), Math.sqrt(16_000_000 / (w * h)));
    return { w: Math.floor(w * scale), h: Math.floor(h * scale), angle };
  });
}

function attachLogs(page) {
  const logs = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (msg) => { if (msg.type() === 'error') logs.consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => logs.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    const failure = req.failure()?.errorText || '';
    if (!/ERR_ABORTED/.test(failure)) logs.failedRequests.push(`${req.url()} :: ${failure}`);
  });
  return logs;
}

async function openApp(page) {
  await page.goto(`${BASE}/app/pdf-to-jpg/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[data-file]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => {
    const run = document.querySelector('[data-run]');
    return run && !run.disabled;
  });
}

async function pick(page, filePath) {
  await page.locator('input[data-file]').setInputFiles(filePath);
  await page.waitForFunction(() => {
    const selection = document.querySelector('[data-selection]');
    const groupError = document.querySelector('[data-group-error]');
    return selection?.hidden === false || (groupError?.textContent || '').trim().length > 0;
  }, null, { timeout: 15000 });
}

async function run(page) {
  await page.locator('[data-run]').click();
  await page.waitForFunction(() => {
    const results = document.querySelector('[data-results]');
    const error = document.querySelector('[data-error-summary][data-visible]');
    const busy = document.querySelector('form')?.getAttribute('aria-busy') === 'true';
    return !busy && (results?.hidden === false || error);
  }, null, { timeout: 240000 });
}

async function collect(page, label) {
  const linkCount = await page.locator('[data-result-list] a[download]').count();
  const files = [];
  for (let i = 0; i < linkCount; i++) {
    const link = page.locator('[data-result-list] a[download]').nth(i);
    const filename = await link.getAttribute('download');
    const href = await link.getAttribute('href');
    const b64 = await page.evaluate(async (url) => {
      const blob = await (await fetch(url)).blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let out = '';
      for (let j = 0; j < bytes.length; j += 0x8000) out += String.fromCharCode(...bytes.subarray(j, j + 0x8000));
      return btoa(out);
    }, href);
    const target = path.join(DL, label, filename);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(b64, 'base64'));
    files.push({ filename, path: target });
  }
  // One real download click proves the anchor download path works.
  let realDownload = null;
  if (linkCount) {
    for (let attempt = 0; attempt < 3 && !realDownload; attempt++) {
      try {
        const link = page.locator('[data-result-list] a[download]').first();
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), link.click()]);
        realDownload = download.suggestedFilename();
      } catch { /* Chromium throttles rapid automatic downloads; retry once */ }
    }
  }
  let zip = null;
  const zipRow = page.locator('.result-zip');
  if (await zipRow.isVisible().catch(() => false)) {
    for (let attempt = 0; attempt < 3 && !zip; attempt++) {
      try {
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), zipRow.locator('button').click()]);
        const target = path.join(DL, label, download.suggestedFilename());
        fs.mkdirSync(path.dirname(target), { recursive: true });
        await download.saveAs(target);
        zip = { filename: download.suggestedFilename(), path: target };
      } catch { /* retry */ }
    }
  }
  const error = (await page.locator('[data-error]').textContent().catch(() => '') || '').trim();
  const optionErrors = await page.locator('[data-option-error]:not([hidden])').allTextContents().catch(() => []);
  const groupError = (await page.locator('[data-group-error]').textContent().catch(() => '') || '').trim();
  return { files, zip, error, optionErrors, groupError, realDownload };
}

async function verifyJpgs(label, files, expected, result) {
  const problems = [];
  const actual = [];
  for (const file of files) {
    const buf = fs.readFileSync(file.path);
    const info = jpegInfo(buf);
    const meta = await sharp(buf).metadata().catch((e) => ({ error: e.message }));
    actual.push({ filename: file.filename, magic: info.magic, width: meta.width, height: meta.height, format: meta.format });
    if (!info.magic || meta.format !== 'jpeg') problems.push(`${file.filename}: not a JPEG (magic=${info.magic} format=${meta.format})`);
  }
  if (expected) {
    if (files.length !== expected.length) problems.push(`expected ${expected.length} outputs, got ${files.length}`);
    files.forEach((file, i) => {
      const exp = expected[i];
      const act = actual[i];
      if (exp && act && (act.width !== exp.w || act.height !== exp.h)) {
        problems.push(`${file.filename}: expected ${exp.w}x${exp.h}, got ${act.width}x${act.height} (page angle ${exp.angle})`);
      }
    });
  }
  if (result) record({ label, kind: 'jpg', problems, actual });
  return problems;
}

async function verifyZip(label, zip, pageCount) {
  const problems = [];
  if (!zip) {
    if (pageCount > 1) problems.push(`no ZIP offered for ${pageCount} outputs`);
  } else {
    const buf = fs.readFileSync(zip.path);
    const { entries, declared } = zipEntries(buf);
    if (entries.length !== pageCount) problems.push(`ZIP entry count ${entries.length} != page count ${pageCount}`);
    if (declared !== entries.length) problems.push(`ZIP EOCD declares ${declared}, parsed ${entries.length}`);
    for (const entry of entries) {
      if (!jpegInfo(entry.data).magic) problems.push(`ZIP entry ${entry.name} is not a JPEG`);
    }
    if (new Set(entries.map((e) => e.name)).size !== entries.length) problems.push('ZIP has duplicate entry names');
    record({ label, kind: 'zip', declared, entries: entries.map((e) => e.name), problems });
  }
  return problems;
}

async function convertScenario(page, label, filePath, pages, { expectError } = {}) {
  const logs = attachLogs(page);
  await openApp(page);
  await pick(page, filePath);
  if (pages !== undefined) await page.getByLabel('Pages to export').fill(pages);
  await page.screenshot({ path: path.join(SHOTS, `${label}-before.png`), fullPage: true });
  await run(page);
  const collected = await collect(page, label);
  await page.screenshot({ path: path.join(SHOTS, `${label}-after.png`), fullPage: true });

  let expected = null;
  const loadable = /\.pdf$/i.test(filePath) && fs.existsSync(filePath);
  if (loadable) expected = await expectedDims(filePath).catch(() => null);
  let order = null;
  if (expected && pages !== undefined && pages.trim()) {
    order = parsePageOrder(pages, expected.length);
    if (order) expected = order.map((n) => expected[n - 1]);
    else expected = null; // invalid range: error expected instead
  }

  const entry = {
    label,
    input: path.basename(filePath),
    pages,
    outputs: collected.files.map((f) => f.filename),
    realDownload: collected.realDownload,
    zip: collected.zip?.filename ?? null,
    error: collected.error,
    optionErrors: collected.optionErrors,
    groupError: collected.groupError,
    logs,
  };
  if (expectError) {
    entry.problems = collected.error || collected.groupError ? [] : ['expected an error message, none shown'];
    if (!collected.error && !collected.groupError) entry.problems.push('no error text');
  } else if (collected.error) {
    entry.problems = [`unexpected error: ${collected.error}`];
  } else {
    entry.problems = await verifyJpgs(label, collected.files, expected, null);
    if (order) {
      const names = collected.files.map((f) => f.filename);
      const pagesInNames = names.map((name) => Number(/-page-(\d+)\.jpg$/.exec(name)?.[1]));
      if (pagesInNames.join(',') !== order.join(',')) entry.problems.push(`filename page order [${pagesInNames}] != expected [${order}]`);
    }
    entry.problems.push(...await verifyZip(label, collected.zip, collected.files.length));
    if (collected.files.length && !collected.realDownload) entry.problems.push('real download click produced no download');
  }
  record(entry);
  return entry;
}

async function behaviorPhase(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  const valid = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
    'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf', 'blank-mixed.pdf'];
  for (const name of valid) {
    await convertScenario(page, name.replace(/\.pdf$/, ''), path.join(CORPUS, name));
  }
  await convertScenario(page, 'sixty-blank', path.join(CORPUS, 'sixty-pages.pdf'), '', { expectError: true });
  await convertScenario(page, 'sixty-limit', path.join(CORPUS, 'sixty-pages.pdf'), '1-31', { expectError: true });
  await convertScenario(page, 'sixty-two', path.join(CORPUS, 'sixty-pages.pdf'), '1-2');

  for (const name of ['corrupt.pdf', 'not-a-pdf.pdf', 'protected.pdf']) {
    await convertScenario(page, name.replace(/\.pdf$/, ''), path.join(CORPUS, name), '', { expectError: true });
  }
  // zero-byte and non-pdf are rejected at selection time (workspace stays hidden)
  {
    const logs = attachLogs(page);
    await openApp(page);
    await pick(page, path.join(CORPUS, 'zero-byte.pdf'));
    await page.screenshot({ path: path.join(SHOTS, 'zero-byte-after.png'), fullPage: true });
    record({ label: 'zero-byte', input: 'zero-byte.pdf', groupError: (await page.locator('[data-group-error]').textContent())?.trim(), error: (await page.locator('[data-error]').textContent())?.trim(), logs });
  }
  {
    const logs = attachLogs(page);
    await openApp(page);
    await pick(page, path.join(CORPUS, 'unicode.txt'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, 'non-pdf-after.png'), fullPage: true });
    record({ label: 'non-pdf', input: 'unicode.txt', groupError: (await page.locator('[data-group-error]').textContent())?.trim(), logs });
  }
  await context.close();
}

async function rangesPhase(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const simple = path.join(CORPUS, 'simple-3p.pdf');
  const cases = [
    ['range-empty', '', false],
    ['range-single', '1', false],
    ['range-order', '2,1', false],
    ['range-dupes', '1,1', false],
    ['range-dash', '1,3-3', false],
    ['range-en-dash', '1 – 3', false],
    ['range-too-high', '1-999', true],
    ['range-desc', '5-2', true],
    ['range-zero', '0', true],
    ['range-abc', 'abc', true],
    ['range-trailing-dash', '1-', true],
    ['range-long', '1'.repeat(400), true],
  ];
  for (const [label, value, expectError] of cases) {
    await convertScenario(page, label, simple, value, { expectError });
  }
  await context.close();
}

async function layoutPhase(browser) {
  for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, isMobile: name === 'mobile', hasTouch: name === 'mobile' });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const logs = attachLogs(page);
    for (const route of ['/app/pdf-to-jpg/', '/pdf-tools/pdf-to-jpg/']) {
      await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        bodyScrollWidth: document.body.scrollWidth,
      }));
      record({ label: `layout-${name}${route.replace(/\//g, '-')}`, kind: 'layout', overflow, logs: { ...logs } });
      await page.screenshot({ path: path.join(SHOTS, `layout-${name}${route.replace(/\//g, '-')}.png`), fullPage: true });
    }
    // With a file selected + results, at each viewport
    await openApp(page);
    await pick(page, path.join(CORPUS, 'one-page.pdf'));
    const beforeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await run(page);
    await page.locator('[data-result-list] a[download]').first().waitFor();
    const afterOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const clipped = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const bad = [];
      for (const el of document.querySelectorAll('main *')) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > vw + 1 || r.left < -1)) {
          const style = getComputedStyle(el);
          if (style.position === 'fixed') continue;
          bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(r.right)} left=${Math.round(r.left)}`);
        }
      }
      return [...new Set(bad)].slice(0, 15);
    });
    record({ label: `layout-${name}-results`, kind: 'layout', beforeOverflow, afterOverflow, clipped, logs: { ...logs } });
    await page.screenshot({ path: path.join(SHOTS, `layout-${name}-results.png`), fullPage: true });
    await context.close();
  }
}

const phase = process.argv[2] || 'all';
const browser = await chromium.launch({ headless: true });
try {
  if (phase === 'behavior' || phase === 'all') await behaviorPhase(browser);
  if (phase === 'ranges' || phase === 'all') await rangesPhase(browser);
  if (phase === 'layout' || phase === 'all') await layoutPhase(browser);
} finally {
  await browser.close();
}
console.log(JSON.stringify(report.map(({ label, problems, error }) => ({ label, problems, error })), null, 2));
