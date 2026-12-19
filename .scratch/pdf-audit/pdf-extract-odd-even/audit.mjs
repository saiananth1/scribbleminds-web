import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFArray } from 'pdf-lib';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const corpusDir = path.join(root, '.scratch/pdf-edge-corpus/files');
const outDir = path.join(root, '.scratch/pdf-audit/pdf-extract-odd-even');
const dlDir = path.join(outDir, 'downloads');
await mkdir(dlDir, { recursive: true });

const PDFS = ['acroform.pdf','attachment.pdf','blank-mixed.pdf','corrupt.pdf','images.pdf','mixed-sizes.pdf','not-a-pdf.pdf','one-page.pdf','protected.pdf','rotated.pdf','scanned.pdf','simple-3p.pdf','sixty-pages.pdf','tables.pdf','twelve-pages.pdf','zero-byte.pdf'];

function contentBytes(doc, page) {
  const contents = page.node.Contents();
  if (!contents) return Buffer.alloc(0);
  const refs = contents instanceof PDFArray ? Array.from({ length: contents.size() }, (_, i) => contents.get(i)) : [contents];
  const parts = refs.map((r) => {
    const obj = doc.context.lookup(r);
    if (obj && obj.contents) return Buffer.from(obj.contents);
    return Buffer.from(String(obj));
  });
  return Buffer.concat(parts);
}

async function fingerprint(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  return {
    count: doc.getPageCount(),
    pages: doc.getPages().map((p) => {
      const s = p.getSize();
      return {
        w: Math.round(s.width * 100) / 100,
        h: Math.round(s.height * 100) / 100,
        rot: p.getRotation().angle,
        content: contentBytes(doc, p).toString('base64'),
      };
    }),
  };
}

const results = { runs: [], invalid: [], console: [], layout: [] };
const browser = await chromium.launch();

async function newPage(viewport) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  return { page, logs };
}

async function waitOutcome(page) {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    return (err && err.offsetParent !== null && err.textContent.trim()) || (meta && meta.textContent.trim());
  }, undefined, { timeout: 90_000 });
  const err = await page.locator('[data-wb-error]').innerText().catch(() => '');
  const meta = await page.locator('[data-wb-meta]').innerText().catch(() => '');
  return { error: err.trim(), meta: meta.trim() };
}

async function runOne(name, parity) {
  const inputPath = path.join(corpusDir, name);
  const inputBytes = await readFile(inputPath);
  let inputFp = null;
  try { inputFp = await fingerprint(inputBytes); } catch (e) { inputFp = { error: e.message }; }

  const { page, logs } = await newPage({ width: 1440, height: 1000 });
  const rec = { name, parity, inputPages: inputFp.count ?? null, logs };
  try {
    await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=file]').setInputFiles(inputPath);
    await page.locator('select[name=parity]').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('select[name=parity]').selectOption(parity);
    await page.locator('[data-wb-run]').click();
    const outcome = await waitOutcome(page);
    rec.error = outcome.error;
    rec.meta = outcome.meta;
    const links = page.locator('[data-wb-actions] a');
    rec.downloadLinks = await links.count();
    if (!outcome.error && rec.downloadLinks) {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), links.first().click()]);
      rec.filename = download.suggestedFilename();
      const dlPath = path.join(dlDir, `${name.replace(/\.pdf$/, '')}-${parity}.pdf`);
      await download.saveAs(dlPath);
      rec.savedPath = dlPath;
      const outBytes = await readFile(dlPath);
      try {
        const outFp = await fingerprint(outBytes);
        rec.outputPages = outFp.count;
        const n = inputFp.count;
        const expectedIdx = parity === 'odd'
          ? Array.from({ length: Math.ceil(n / 2) }, (_, i) => i * 2)
          : Array.from({ length: Math.floor(n / 2) }, (_, i) => i * 2 + 1);
        rec.expectedPages = expectedIdx.length;
        rec.pageCountOk = outFp.count === expectedIdx.length;
        rec.pagesMatch = outFp.count === expectedIdx.length && expectedIdx.every((srcIdx, i) =>
          JSON.stringify(outFp.pages[i]) === JSON.stringify(inputFp.pages[srcIdx]));
        rec.actualFirstPages = outFp.pages.slice(0, 3).map((p) => `${p.w}x${p.h}@${p.rot}`);
      } catch (e) {
        rec.outputError = e.message;
      }
    }
  } catch (e) {
    rec.harnessError = e.message;
    await page.screenshot({ path: path.join(outDir, `run-${name}-${parity}-harness.png`) }).catch(() => {});
  }
  results.runs.push(rec);
  await page.close();
  return rec;
}

for (const name of PDFS) {
  for (const parity of ['odd', 'even']) {
    const rec = await runOne(name, parity);
    console.log(`${name} [${parity}] input=${rec.inputPages} expected=${rec.expectedPages} out=${rec.outputPages} match=${rec.pagesMatch} err=${JSON.stringify(rec.error || '')} meta=${JSON.stringify(rec.meta || '')} harness=${rec.harnessError || ''} logs=${rec.logs.length}`);
  }
}

// ---- controls: Upload again resets the workspace; parity select toggles; preview zoom controls ----
{
  const { page, logs } = await newPage({ width: 1440, height: 1000 });
  const ctl = { name: 'controls', steps: [], logs };
  try {
    await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=file]').setInputFiles(path.join(corpusDir, 'simple-3p.pdf'));
    await page.locator('select[name=parity]').waitFor({ state: 'visible' });
    ctl.steps.push(`parity initial=${await page.locator('select[name=parity]').inputValue()}`);
    await page.locator('select[name=parity]').selectOption('even');
    ctl.steps.push(`parity after select=${await page.locator('select[name=parity]').inputValue()}`);
    // preview zoom controls
    for (const label of ['+', '−', 'Fit']) {
      const btn = page.getByRole('button', { name: label, exact: true }).first();
      const visible = await btn.isVisible().catch(() => false);
      if (visible) { await btn.click(); ctl.steps.push(`clicked zoom ${label}`); }
      else ctl.steps.push(`zoom ${label} not visible`);
    }
    // Upload again
    await page.getByRole('button', { name: 'Upload again' }).click();
    await page.waitForTimeout(400);
    ctl.steps.push(`after upload-again: file input visible=${await page.locator('input[type=file]').isVisible()} parity visible=${await page.locator('select[name=parity]').isVisible().catch(() => false)} run visible=${await page.locator('[data-wb-run]').isVisible().catch(() => false)} meta=${JSON.stringify(await page.locator('[data-wb-meta]').innerText().catch(() => ''))}`);
  } catch (e) {
    ctl.harnessError = e.message;
  }
  results.controls = ctl;
  await page.close();
}

// ---- invalid input: no file + corrupt corpus files ----
for (const name of ['not-a-pdf.pdf', 'corrupt.pdf', 'zero-byte.pdf']) {
  const { page, logs } = await newPage({ width: 1440, height: 1000 });
  const rec = { name, logs };
  try {
    await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=file]').setInputFiles(path.join(corpusDir, name));
    await page.locator('[data-wb-run]').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    await page.locator('[data-wb-run]').click({ timeout: 5000 }).catch((e) => { rec.clickError = e.message; });
    const outcome = await waitOutcome(page);
    rec.error = outcome.error;
    rec.meta = outcome.meta;
    rec.downloadLinks = await page.locator('[data-wb-actions] a').count();
    await page.screenshot({ path: path.join(outDir, `invalid-${name.replace(/\.pdf$/, '')}.png`) });
  } catch (e) {
    rec.harnessError = e.message;
  }
  results.invalid.push(rec);
  console.log(`invalid ${name}: err=${JSON.stringify(rec.error || '')} links=${rec.downloadLinks} harness=${rec.harnessError || ''}`);
  await page.close();
}

// ---- layout overflow at both viewports, both routes, before and after a result ----
for (const viewport of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
  for (const route of ['/pdf-tools/pdf-extract-odd-even/', '/app/pdf-extract-odd-even/']) {
    const { page, logs } = await newPage({ width: viewport.width, height: viewport.height });
    const rec = { viewport: viewport.label, route, logs };
    try {
      await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
      const m = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScroll: document.body.scrollWidth }));
      rec.initial = m;
      if (route.startsWith('/app')) {
        await page.locator('input[type=file]').setInputFiles(path.join(corpusDir, 'twelve-pages.pdf'));
        await page.locator('[data-wb-run]').click();
        await waitOutcome(page);
        const m2 = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScroll: document.body.scrollWidth }));
        rec.afterResult = m2;
      }
      await page.screenshot({ path: path.join(outDir, `layout-${viewport.label}-${route.startsWith('/app') ? 'app' : 'landing'}.png`), fullPage: true });
    } catch (e) {
      rec.harnessError = e.message;
    }
    results.layout.push(rec);
    console.log(`layout ${viewport.label} ${route}: initial=${JSON.stringify(rec.initial)} after=${JSON.stringify(rec.afterResult)} harness=${rec.harnessError || ''}`);
    await page.close();
  }
}

await browser.close();
await writeFile(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log('WROTE results.json');
