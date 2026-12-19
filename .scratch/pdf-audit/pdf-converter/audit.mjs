import { chromium } from 'playwright';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const APP = `${BASE}/app/pdf-converter/`;
const LANDING = `${BASE}/pdf-tools/pdf-converter/`;
const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = `${ROOT}/.scratch/pdf-edge-corpus/files`;
const IMAGES = `${ROOT}/tests/fixtures/image-tools`;
const OUT = `${ROOT}/.scratch/pdf-audit/pdf-converter`;

const group = process.argv[2] ?? 'all';

const MIME = {
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', html: 'text/html', htm: 'text/html',
  md: 'text/markdown', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', svg: 'image/svg+xml', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
  avif: 'image/avif', heic: 'image/heic', heif: 'image/heif',
};

function mimeOf(name) {
  const ext = name.split('.').pop().toLowerCase();
  return MIME[ext] ?? 'application/octet-stream';
}

const CASES = [
  // ---- PDF inputs -> page images ----
  { id: 'pdf-simple-3p-jpg', group: 'pdf', file: 'simple-3p.pdf', expectCount: 3, expectFormat: 'jpg' },
  { id: 'pdf-simple-3p-png', group: 'pdf', file: 'simple-3p.pdf', tile: ['pdf-output', 'png'], expectCount: 3, expectFormat: 'png' },
  { id: 'pdf-mixed-sizes', group: 'pdf', file: 'mixed-sizes.pdf', expectCount: 5, expectFormat: 'jpg' },
  { id: 'pdf-rotated', group: 'pdf', file: 'rotated.pdf', expectCount: 4, expectFormat: 'jpg' },
  { id: 'pdf-images', group: 'pdf', file: 'images.pdf', tile: ['pdf-output', 'png'], expectCount: 2, expectFormat: 'png' },
  { id: 'pdf-tables', group: 'pdf', file: 'tables.pdf', expectCount: 2, expectFormat: 'jpg' },
  { id: 'pdf-acroform', group: 'pdf', file: 'acroform.pdf', expectCount: 1, expectFormat: 'jpg' },
  { id: 'pdf-attachment', group: 'pdf', file: 'attachment.pdf', expectCount: 1, expectFormat: 'jpg' },
  { id: 'pdf-scanned', group: 'pdf', file: 'scanned.pdf', expectCount: 1, expectFormat: 'jpg' },
  { id: 'pdf-blank-mixed', group: 'pdf', file: 'blank-mixed.pdf', expectCount: 4, expectFormat: 'jpg' },
  { id: 'pdf-one-page', group: 'pdf', file: 'one-page.pdf', expectCount: 1, expectFormat: 'jpg' },
  { id: 'pdf-twelve-pages-png', group: 'pdf', file: 'twelve-pages.pdf', tile: ['pdf-output', 'png'], expectCount: 12, expectFormat: 'png', testZip: true },
  { id: 'pdf-sixty-pages', group: 'pdf', file: 'sixty-pages.pdf', expectError: /Export up to 30 pages/i },
  { id: 'pdf-corrupt', group: 'pdf', file: 'corrupt.pdf', expectError: /could not be opened|encrypted|password/i },
  { id: 'pdf-not-a-pdf', group: 'pdf', file: 'not-a-pdf.pdf', expectError: /not a readable PDF|valid PDF|could not be opened/i },
  { id: 'pdf-protected', group: 'pdf', file: 'protected.pdf', expectError: /encrypted|password/i },
  { id: 'pdf-zero-byte', group: 'pdf', file: 'zero-byte.pdf', expectSelectionError: /empty/i },
  { id: 'pdf-md-wrong-type', group: 'pdf', file: 'complex.md', expectSelectionError: /isn't supported|cannot|not supported|choose/i },

  // ---- text/document inputs ----
  { id: 'txt-notes', group: 'docs', file: `${ROOT}/tests/fixtures/examples/pdf-converter/notes.txt`, expectCount: 1, expectFormat: 'pdf', expectPages: 1, expectText: ['PDF Converter check', 'This note travelled from TXT to PDF.', 'The words stay selectable; the page is US Letter.'], expectSizes: [[612, 792]] },
  { id: 'txt-unicode', group: 'docs', file: 'unicode.txt', expectError: /characters outside|invalid|could not be converted/i },
  { id: 'csv-quoted-multiline', group: 'docs', file: 'quoted-multiline.csv', expectCount: 1, expectFormat: 'pdf', expectText: ['Ada', 'Line one', 'Line two', '1,234.50', 'Grace'] },
  { id: 'csv-semicolon', group: 'docs', file: 'semicolon.csv', expectCount: 1, expectFormat: 'pdf', expectText: ['name;qty;price', 'Widget;2;9'] },
  { id: 'csv-bom', group: 'docs', file: 'bom.csv', expectCount: 1, expectFormat: 'pdf', expectText: ['col1', 'col2', 'x', 'y'] },
  { id: 'csv-wide-200', group: 'docs', file: 'wide-200.csv', expectCount: 1, expectFormat: 'pdf', minPages: 5 },
  { id: 'csv-unicode', group: 'docs', file: 'unicode.csv', expectError: /characters outside|invalid|could not be converted/i },
  { id: 'csv-ragged', group: 'docs', file: 'ragged.csv', expectCount: 1, expectFormat: 'pdf', expectText: ['a b c', '1 2', '3 4 5 6'] },
  { id: 'csv-empty', group: 'docs', file: 'empty.csv', expectSelectionError: /empty/i },
  { id: 'html-rich', group: 'docs', file: 'rich.html', expectError: /characters outside|invalid|could not be converted/i },

  // ---- images -> PDF ----
  { id: 'img-jpg-a4-portrait', group: 'images', file: `${IMAGES}/rgb.jpg`, expectCount: 1, expectFormat: 'pdf', expectSizes: [[595.28, 841.89]] },
  { id: 'img-png-a4', group: 'images', file: `${IMAGES}/scene.png`, expectCount: 1, expectFormat: 'pdf', expectSizes: [[595.28, 841.89]] },
  { id: 'img-jpg-letter-landscape-small', group: 'images', file: `${IMAGES}/rgb.jpg`, tile: ['paper-size', 'letter'], tile2: ['image-orientation', 'landscape'], margin: 'small', expectCount: 1, expectFormat: 'pdf', expectSizes: [[792, 612]] },
  { id: 'img-png-fit-large-landscape', group: 'images', file: `${IMAGES}/scene.png`, tile: ['paper-size', 'fit'], tile2: ['image-orientation', 'landscape'], margin: 'large', expectCount: 1, expectFormat: 'pdf', fitMargin: 36 },
  { id: 'img-png-fit-portrait-none', group: 'images', file: `${IMAGES}/scene.png`, tile: ['paper-size', 'fit'], margin: 'none', expectCount: 1, expectFormat: 'pdf', fitMargin: 0 },
  { id: 'img-webp', group: 'images', file: `${IMAGES}/rgba.webp`, expectCount: 1, expectFormat: 'pdf', expectSizes: [[595.28, 841.89]] },
  { id: 'img-gif', group: 'images', file: `${IMAGES}/motion.gif`, expectCount: 1, expectFormat: 'pdf' },
  { id: 'img-svg', group: 'images', file: `${IMAGES}/local.svg`, expectCount: 1, expectFormat: 'pdf' },
  { id: 'img-bmp', group: 'images', file: `${IMAGES}/red-and-transparent.bmp`, expectCount: 1, expectFormat: 'pdf' },
  { id: 'img-tiff', group: 'images', file: `${IMAGES}/rgba.tiff`, expectCount: 1, expectFormat: 'pdf' },
  { id: 'img-avif', group: 'images', file: `${IMAGES}/rgba.avif`, expectCount: 1, expectFormat: 'pdf' },
  { id: 'img-heic', group: 'images', file: `${IMAGES}/still.heic`, expectCount: 1, expectFormat: 'pdf' },

  // ---- landing route smoke ----
  { id: 'landing-simple-3p-png', group: 'landing', url: LANDING, file: 'simple-3p.pdf', tile: ['pdf-output', 'png'], expectCount: 3, expectFormat: 'png' },
];

function log(...args) { console.log(...args); }

async function pdfSourcePages(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPages().map((page) => {
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const w = page.getWidth(), h = page.getHeight();
    return rotation === 90 || rotation === 270 ? [h, w] : [w, h];
  });
}

async function pdfPages(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const texts = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
      page.cleanup();
    }
    return texts;
  } finally {
    await task.destroy();
  }
}

async function fileBytes(p) { return readFile(p); }

async function chooseFile(page, name, bytes) {
  const chooser = page.waitForEvent('filechooser', { timeout: 20000 });
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await chooser).setFiles({ name, mimeType: mimeOf(name), buffer: bytes });
}

async function runCase(browser, c) {
  const caseDir = path.join(OUT, c.id);
  await mkdir(caseDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const events = [];
  page.on('console', (m) => { if (m.type() === 'error') events.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => events.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    const failure = r.failure()?.errorText ?? '';
    if (/ERR_ABORTED/.test(failure)) return;
    events.push(`requestfailed: ${r.url()} ${failure}`);
  });

  const record = { id: c.id, file: path.basename(c.file), ok: true, problems: [], events };
  const fail = (msg) => { record.ok = false; record.problems.push(msg); };
  try {
    await page.goto(c.url ?? APP, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Choose file' }).waitFor({ timeout: 30000 });
    const bytes = await fileBytes(c.file.startsWith('/') ? c.file : path.join(CORPUS, c.file));
    await chooseFile(page, path.basename(c.file), bytes);

    await page.waitForFunction(() => {
      const workspace = document.querySelector('.converter-workspace');
      const groupError = document.querySelector('.group-error');
      const alert = document.querySelector('.form-error [role="alert"]');
      return Boolean((workspace && !workspace.hidden)
        || (groupError && groupError.textContent.trim())
        || (alert && alert.textContent.trim()));
    }, null, { timeout: 60000 });

    const afterSelect = await page.evaluate(() => ({
      workspaceOpen: !document.querySelector('.converter-workspace')?.hidden,
      groupError: document.querySelector('.group-error')?.textContent.trim() ?? '',
      alert: document.querySelector('.form-error [role="alert"]')?.textContent.trim() ?? '',
    }));

    if (c.expectSelectionError) {
      const text = `${afterSelect.groupError} ${afterSelect.alert}`;
      if (!c.expectSelectionError.test(text)) fail(`selection error mismatch: expected ${c.expectSelectionError}, got "${text}"`);
      if (afterSelect.workspaceOpen) fail('workspace opened for a rejected file');
      record.selectionError = text;
      return record;
    }
    if (!afterSelect.workspaceOpen) {
      fail(`workspace did not open: "${afterSelect.groupError || afterSelect.alert}"`);
      return record;
    }

    if (c.tile) {
      await page.locator(`button[data-format-field="${c.tile[0]}"][data-format-value="${c.tile[1]}"]`).first().click();
    }
    if (c.tile2) {
      await page.locator(`button[data-format-field="${c.tile2[0]}"][data-format-value="${c.tile2[1]}"]`).first().click();
    }
    if (c.margin) {
      await page.locator('[data-converter-margin]').selectOption(c.margin);
    }

    const selectedValues = await page.evaluate(() => {
      const values = {};
      for (const el of document.querySelectorAll('form select')) values[el.name] = el.value;
      const pressed = [...document.querySelectorAll('button[data-format-value][aria-pressed="true"]')].map(b => `${b.dataset.formatField}=${b.dataset.formatValue}`);
      return { values, pressed };
    });
    record.selectedValues = selectedValues;

    await page.locator('button[type="submit"]').click();
    await page.waitForFunction(() => {
      const results = document.querySelector('.results');
      const alert = document.querySelector('.form-error [role="alert"]');
      return Boolean((results && !results.hidden) || (alert && alert.textContent.trim()));
    }, null, { timeout: 240000 });

    const state = await page.evaluate(() => {
      const results = document.querySelector('.results');
      const alert = document.querySelector('.form-error [role="alert"]');
      const summary = document.querySelector('.result-summary');
      const zipRow = document.querySelector('.result-zip');
      return {
        resultVisible: Boolean(results && !results.hidden),
        alert: alert?.textContent.trim() ?? '',
        summary: summary && !summary.hidden ? summary.textContent.trim() : '',
        links: [...document.querySelectorAll('.results a[download]')].map(a => a.getAttribute('download')),
        zipVisible: Boolean(zipRow && !zipRow.hidden),
        resetVisible: Boolean(document.querySelector('.result-reset') && !document.querySelector('.result-reset').hidden),
        previewText: document.querySelector('.converter-preview-meta')?.textContent.trim() ?? '',
      };
    });
    record.result = state;

    if (c.expectError) {
      if (!c.expectError.test(state.alert)) fail(`error mismatch: expected ${c.expectError}, got "${state.alert}"`);
      if (state.links.length) fail(`unexpected downloads after error: ${state.links.join(', ')}`);
      if (state.resultVisible) fail('results shown after error');
      return record;
    }

    if (state.alert) { fail(`unexpected error: ${state.alert}`); return record; }
    if (!state.resultVisible) { fail('no results and no error'); return record; }
    if (typeof c.expectCount === 'number' && state.links.length !== c.expectCount) {
      fail(`expected ${c.expectCount} outputs, got ${state.links.length}: ${state.links.join(', ')}`);
    }
    if (c.testZip && !state.zipVisible) fail('ZIP download button missing for multi-output result');

    // Download every output. Chromium occasionally withholds one download
    // event when many blob downloads fire back-to-back, so retry once.
    const downloaded = [];
    const links = page.locator('.results a[download]');
    const count = await links.count();
    for (let i = 0; i < count; i += 1) {
      let download;
      try {
        [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          links.nth(i).click(),
        ]);
      } catch {
        [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          links.nth(i).click(),
        ]);
        record.retried = [...(record.retried ?? []), i];
      }
      const name = download.suggestedFilename();
      const dest = path.join(caseDir, name);
      await download.saveAs(dest);
      downloaded.push(dest);
    }
    record.downloads = downloaded.map((p) => path.basename(p));

    if (c.testZip) {
      let zip;
      try {
        [zip] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          page.locator('.result-zip button').click(),
        ]);
      } catch {
        [zip] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          page.locator('.result-zip button').click(),
        ]);
        record.zipRetried = true;
      }
      const zipPath = path.join(caseDir, zip.suggestedFilename());
      await zip.saveAs(zipPath);
      record.zip = path.basename(zipPath);
    }

    // Verify each artifact.
    const sourceBytes = bytes;
    const sourcePages = /\.pdf$/i.test(c.file) ? await pdfSourcePages(sourceBytes) : null;
    for (const p of downloaded) {
      const ext = p.split('.').pop().toLowerCase();
      if (ext === 'jpg' || ext === 'jpeg' || ext === 'png') {
        const meta = await sharp(p).metadata();
        if (!meta.width || !meta.height) fail(`${path.basename(p)}: invalid image`);
        if (c.expectFormat === 'jpg' && meta.format !== 'jpeg') fail(`${path.basename(p)}: expected JPEG, got ${meta.format}`);
        if (c.expectFormat === 'png' && meta.format !== 'png') fail(`${path.basename(p)}: expected PNG, got ${meta.format}`);
        const index = Number(/page-(\d+)\./.exec(p)?.[1]);
        if (sourcePages && index && sourcePages[index - 1]) {
          const [w, h] = sourcePages[index - 1];
          const scale = Math.min(2, 4000 / Math.max(w, h), Math.sqrt(16_000_000 / (w * h)));
          const ew = Math.floor(w * scale), eh = Math.floor(h * scale);
          if (Math.abs(meta.width - ew) > 2 || Math.abs(meta.height - eh) > 2) {
            fail(`${path.basename(p)}: rendered ${meta.width}x${meta.height}, expected ~${ew}x${eh} from source page ${index} (${w}x${h})`);
          }
        }
      } else if (ext === 'pdf') {
        const pdfBytes = await readFile(p);
        const doc = await PDFDocument.load(pdfBytes);
        const pages = doc.getPageCount();
        if (typeof c.expectPages === 'number' && pages !== c.expectPages) fail(`${path.basename(p)}: ${pages} pages, expected ${c.expectPages}`);
        if (typeof c.minPages === 'number' && pages < c.minPages) fail(`${path.basename(p)}: ${pages} pages, expected at least ${c.minPages}`);
        if (c.expectSizes) {
          const sizes = doc.getPages().map((pg) => [pg.getWidth(), pg.getHeight()]);
          for (const [i, [ew, eh]] of c.expectSizes.entries()) {
            const [w, h] = sizes[i] ?? [];
            if (Math.abs(w - ew) > 0.5 || Math.abs(h - eh) > 0.5) fail(`${path.basename(p)} page ${i + 1}: size ${w}x${h}, expected ${ew}x${eh}`);
          }
        }
        if (c.fitMargin !== undefined) {
          const meta = await sharp(c.file).metadata();
          const [pw, ph] = [doc.getPage(0).getWidth(), doc.getPage(0).getHeight()];
          const innerW = pw - c.fitMargin * 2, innerH = ph - c.fitMargin * 2;
          const expectedRatio = meta.width / meta.height;
          const actualRatio = innerW / innerH;
          if (Math.abs(actualRatio - expectedRatio) / expectedRatio > 0.02) {
            fail(`${path.basename(p)} fit page ratio ${actualRatio.toFixed(3)} does not match image ratio ${expectedRatio.toFixed(3)} (page ${pw}x${ph}, margin ${c.fitMargin})`);
          }
        }
        if (c.expectText) {
          const texts = await pdfPages(pdfBytes);
          const all = texts.join('\n');
          for (const needle of c.expectText) {
            if (!all.includes(needle)) fail(`${path.basename(p)}: text missing "${needle}"`);
          }
        }
      } else {
        fail(`unexpected output extension: ${path.basename(p)}`);
      }
    }
  } catch (error) {
    fail(`runner error: ${error.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(caseDir, 'failure.png'), fullPage: true }).catch(() => {});
  } finally {
    const relevant = events.filter((e) => !/Download the React DevTools/.test(e));
    if (relevant.length) {
      record.events = relevant;
    }
    await context.close();
  }
  return record;
}

async function layoutChecks(browser) {
  const records = [];
  const viewports = [
    { name: 'desktop', width: 1440, height: 1000 },
    { name: 'mobile', width: 390, height: 844 },
  ];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const measure = async (label) => page.evaluate(() => {
      const doc = document.documentElement;
      const overflow = doc.scrollWidth - window.innerWidth;
      const offenders = [];
      const main = document.querySelector('main');
      if (main) {
        for (const el of main.querySelectorAll('*')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          if (el.closest('[hidden]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          if (r.right > window.innerWidth + 1) {
            offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} right=${Math.round(r.right)}`);
          }
        }
      }
      return { overflow, offenders: [...new Set(offenders)].slice(0, 8), scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth };
    });
    const check = async (url, label, prepare) => {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(400);
      if (prepare) await prepare();
      const m = await measure(label);
      await page.screenshot({ path: path.join(OUT, `layout-${label}-${vp.name}.png`), fullPage: false });
      records.push({ label, viewport: vp.name, ...m, ok: m.overflow <= 1 && m.offenders.length === 0 });
    };

    await check(LANDING, `landing-${vp.name}`);
    await check(APP, `app-empty-${vp.name}`);
    const openFile = async () => {
      const bytes = await readFile(path.join(CORPUS, 'simple-3p.pdf'));
      await chooseFile(page, 'simple-3p.pdf', bytes);
      await page.waitForFunction(() => {
        const ws = document.querySelector('.converter-workspace');
        return Boolean(ws && !ws.hidden);
      }, null, { timeout: 60000 });
    };
    await check(APP, `app-workspace-${vp.name}`, openFile);
    await page.locator('button[type="submit"]').click();
    await page.waitForFunction(() => {
      const results = document.querySelector('.results');
      const alert = document.querySelector('.form-error [role="alert"]');
      return Boolean((results && !results.hidden) || (alert && alert.textContent.trim()));
    }, null, { timeout: 240000 });
    const m = await measure(`app-results-${vp.name}`);
    await page.screenshot({ path: path.join(OUT, `layout-app-results-${vp.name}.png`), fullPage: false });
    records.push({ label: `app-results-${vp.name}`, viewport: vp.name, ...m, ok: m.overflow <= 1 && m.offenders.length === 0 });
    await context.close();
  }
  return records;
}

const browser = await chromium.launch();
const records = [];
try {
  if (group === 'all' || group === 'layout') {
    records.push(...await layoutChecks(browser));
  }
  for (const c of CASES) {
    if (group !== 'all' && c.group !== group) continue;
    if (process.env.ONLY && !c.id.includes(process.env.ONLY)) continue;
    log(`RUN ${c.id} (${path.basename(c.file)})`);
    const r = await runCase(browser, c);
    records.push(r);
    log(`  ${r.ok ? 'OK' : 'FAIL'} ${r.problems.join(' | ')}${r.events?.length ? ` [events: ${r.events.join(' ; ')}]` : ''}`);
  }
} finally {
  await browser.close();
}

const reportPath = path.join(OUT, `results-${group}.json`);
await writeFile(reportPath, JSON.stringify(records, null, 2));
log(`\nReport: ${reportPath}`);
const failures = records.filter((r) => r.ok === false);
log(`Cases: ${records.length}, failed: ${failures.length}`);
for (const f of failures) log(`- ${f.id ?? f.label}: ${f.problems?.join(' | ') ?? 'layout overflow'}`);
