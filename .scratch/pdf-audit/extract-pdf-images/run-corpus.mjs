import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { jpegInfo, unzipEntries } from './helpers.mjs';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4361';
const APP = `${BASE}/app/extract-pdf-images/`;
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const fixtures = `${root}/fixtures`;
await mkdir(`${root}/downloads`, { recursive: true });
await mkdir(`${root}/shots`, { recursive: true });

const cases = [
  { file: `${corpus}/images.pdf`, note: 'corpus: 1 RGB DCTDecode JPEG + 1 FlateDecode PNG-style image' },
  { file: `${corpus}/scanned.pdf`, note: 'corpus: image-only page, FlateDecode' },
  { file: `${corpus}/mixed-sizes.pdf`, note: 'corpus: no images' },
  { file: `${corpus}/rotated.pdf`, note: 'corpus: no images' },
  { file: `${corpus}/twelve-pages.pdf`, note: 'corpus: no images' },
  { file: `${corpus}/blank-mixed.pdf`, note: 'corpus: no images' },
  { file: `${corpus}/corrupt.pdf`, note: 'corpus: corrupt' },
  { file: `${corpus}/zero-byte.pdf`, note: 'corpus: zero bytes' },
  { file: `${corpus}/protected.pdf`, note: 'corpus: password-protected' },
  { file: `${corpus}/not-a-pdf.pdf`, note: 'corpus: not a PDF' },
  { file: `${corpus}/tables.pdf`, note: 'corpus: tables, no images' },
  { file: `${corpus}/acroform.pdf`, note: 'corpus: acroform' },
  { file: `${corpus}/attachment.pdf`, note: 'corpus: attachment' },
  { file: `${corpus}/one-page.pdf`, note: 'corpus: 1 page' },
  { file: `${corpus}/sixty-pages.pdf`, note: 'corpus: 60 pages' },
  { file: `${corpus}/simple-3p.pdf`, note: 'corpus: 3 pages' },
  { file: `${fixtures}/multi-jpeg.pdf`, note: 'fixture: 3 distinct JPEGs reused on 2 pages', expectCount: 3 },
  { file: `${fixtures}/thirty-jpegs.pdf`, note: 'fixture: 30 distinct JPEGs (export cap)', expectCount: 30 },
  { file: `${fixtures}/thirty-one-jpegs.pdf`, note: 'fixture: 31 distinct JPEGs (over cap)' },
  { file: `${fixtures}/nested-form.pdf`, note: 'fixture: JPEG inside Form XObject', expectCount: 1 },
  { file: `${fixtures}/masked-jpeg.pdf`, note: 'fixture: JPEG with SMask' },
  { file: `${fixtures}/cmyk-jpeg.pdf`, note: 'fixture: CMYK JPEG' },
  { file: `${fixtures}/decode-jpeg.pdf`, note: 'fixture: JPEG with Decode array' },
  { file: `${fixtures}/hundred-one-pages.pdf`, note: 'fixture: 101 pages' },
];

const results = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });

for (const [index, testCase] of cases.entries()) {
  const name = testCase.file.split('/').pop();
  const slug = name.replace(/[^a-z0-9.-]+/gi, '_');
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('requestfailed', (r) => failedRequests.push(`${r.url()} :: ${r.failure()?.errorText}`));

  const record = { name, note: testCase.note, outcome: null, errorText: null, downloads: [], consoleErrors, pageErrors, failedRequests };
  try {
    await page.goto(APP, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=file]').waitFor({ state: 'attached', timeout: 15000 });
    await page.locator('input[type=file]').setInputFiles(testCase.file);
    await page.waitForTimeout(300);

    const formError = await page.locator('.file-group [data-error], [data-file-error]').first().innerText().catch(() => '');

    const runButton = page.getByRole('button', { name: 'Extract JPEGs' });
    if (!(await runButton.count()) || await runButton.isDisabled()) {
      record.outcome = 'rejected-before-run';
      record.errorText = (await page.locator('[data-error]').first().innerText().catch(() => '')) || formError;
      await page.screenshot({ path: `${root}/shots/${slug}-rejected.png`, fullPage: true });
    } else {
      await runButton.click();
      const errorLoc = page.locator('[data-error]').first();
      const downloadLink = page.getByRole('link', { name: /Download JPG/ });
      const zipButton = page.getByRole('button', { name: /Download all/ });
      await Promise.race([
        errorLoc.waitFor({ state: 'visible', timeout: 45000 }).catch(() => {}),
        downloadLink.first().waitFor({ state: 'visible', timeout: 45000 }).catch(() => {}),
      ]);
      await page.waitForTimeout(400);
      const errorVisible = await errorLoc.isVisible().catch(() => false);
      const links = await downloadLink.count();
      const zipVisible = await zipButton.isVisible().catch(() => false);
      record.zipVisible = zipVisible;
      if (errorVisible) {
        record.outcome = 'error';
        record.errorText = await errorLoc.innerText();
      } else if (links) {
        record.outcome = 'results';
        record.resultCount = links;
        const dir = `${root}/downloads/${slug}`;
        await mkdir(dir, { recursive: true });
        for (let i = 0; i < links; i++) {
          const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.nth(i).click()]);
          const path = `${dir}/${download.suggestedFilename()}`;
          await download.saveAs(path);
          const bytes = await readFile(path);
          const info = jpegInfo(bytes);
          record.downloads.push({ filename: download.suggestedFilename(), size: bytes.length, ...info });
        }
        if (zipVisible) {
          const [download] = await Promise.all([page.waitForEvent('download'), zipButton.click()]);
          const path = `${dir}/${download.suggestedFilename()}`;
          await download.saveAs(path);
          const bytes = await readFile(path);
          const entries = unzipEntries(bytes);
          record.zip = {
            filename: download.suggestedFilename(),
            size: bytes.length,
            entries: entries.map((e) => ({ name: e.name, method: e.method, size: e.size, jpeg: jpegInfo(e.data) })),
          };
        }
        await page.screenshot({ path: `${root}/shots/${slug}-results.png`, fullPage: true });
      } else {
        record.outcome = 'stuck';
        record.bodyText = (await page.locator('body').innerText()).slice(0, 500);
        await page.screenshot({ path: `${root}/shots/${slug}-stuck.png`, fullPage: true });
      }
    }
  } catch (error) {
    record.outcome = 'harness-error';
    record.harnessError = error.message;
    await page.screenshot({ path: `${root}/shots/${slug}-harness-error.png`, fullPage: true }).catch(() => {});
  }
  results.push(record);
  console.log(`[${index + 1}/${cases.length}] ${name}: ${record.outcome}${record.errorText ? ` :: ${record.errorText.replace(/\s+/g, ' ').slice(0, 160)}` : ''}${record.resultCount ? ` :: ${record.resultCount} file(s)` : ''}`);
  await page.close();
}

await browser.close();
await writeFile(`${root}/corpus-results.json`, JSON.stringify(results, null, 2));
console.log('saved', `${root}/corpus-results.json`);
