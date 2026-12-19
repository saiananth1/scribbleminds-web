import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { verifyBooklet } from './verify-lib.mjs';

const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-booklet/corpus-out';
fs.mkdirSync(OUT, { recursive: true });

// A zero-page PDF as an extra invalid-ish input.
const zeroPages = await PDFDocument.create();
fs.writeFileSync('.scratch/pdf-audit/pdf-booklet/zero-pages.pdf', await zeroPages.save());

const cases = [
  { file: 'simple-3p.pdf', expect: 'ok' },
  { file: 'mixed-sizes.pdf', expect: 'ok' },
  { file: 'rotated.pdf', expect: 'ok' },
  { file: 'images.pdf', expect: 'ok' },
  { file: 'tables.pdf', expect: 'ok' },
  { file: 'acroform.pdf', expect: 'ok' },
  { file: 'attachment.pdf', expect: 'ok' },
  { file: 'scanned.pdf', expect: 'ok' },
  { file: 'one-page.pdf', expect: 'ok' },
  { file: 'twelve-pages.pdf', expect: 'ok' },
  { file: 'sixty-pages.pdf', expect: 'ok' },
  { file: 'blank-mixed.pdf', expect: 'ok' },
  { file: 'corrupt.pdf', expect: 'error' },
  { file: 'zero-byte.pdf', expect: 'error' },
  { file: 'not-a-pdf.pdf', expect: 'error' },
  { file: 'protected.pdf', expect: 'error-or-password', known: true },
  { file: '.scratch/pdf-audit/pdf-booklet/zero-pages.pdf', expect: 'any', label: 'zero-pages.pdf' },
  { file: '.scratch/pdf-edge-corpus/files/complex.md', expect: 'error', label: 'complex.md (non-PDF)' },
];

function corpusPath(f) {
  return f.startsWith('.scratch/') ? f : path.join(CORPUS, f);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const results = [];
let currentCase = '';

const consoleLog = [];
page.on('console', (m) => { if (m.type() === 'error') consoleLog.push(`[${currentCase}] [console.error] ${m.text()}`); });
page.on('pageerror', (e) => consoleLog.push(`[${currentCase}] [pageerror] ${e.message}`));
page.on('requestfailed', (r) => consoleLog.push(`[${currentCase}] [requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto('http://127.0.0.1:4361/app/pdf-booklet/', { waitUntil: 'networkidle' });

for (const c of cases) {
  const label = c.label ?? c.file;
  currentCase = label;
  const form = page.locator('form[data-wb-slug="pdf-booklet"]');
  const input = corpusPath(c.file);
  const bytes = fs.readFileSync(input);
  await form.locator('input[type=file]').setInputFiles(input);
  await page.waitForTimeout(900);
  const previewText = (await form.locator('[data-wb-preview]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
  await form.locator('[data-wb-run]').click();
  await page.waitForTimeout(2600);

  const errVisible = await form.locator('[data-wb-error]').isVisible().catch(() => false);
  const error = errVisible ? (await form.locator('[data-wb-error]').textContent()).trim() : '';
  const meta = (await form.locator('[data-wb-meta]').isVisible().catch(() => false)) ? (await form.locator('[data-wb-meta]').textContent()).trim() : '';
  const link = form.locator('[data-wb-actions] a').first();
  const hasDownload = (await link.count()) > 0 && (await link.isVisible().catch(() => false));

  const record = { label, expect: c.expect, error, meta, downloaded: false, problems: [], previewText };
  if (hasDownload) {
    const filename = await link.getAttribute('download');
    const dest = path.join(OUT, `${label.replace(/[^\w.-]+/g, '_')}-${filename}`);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    await download.saveAs(dest);
    record.downloaded = true;
    record.downloadPath = dest;
    record.downloadName = download.suggestedFilename();
    record.bytes = fs.statSync(dest).size;
    try {
      const res = await verifyBooklet(bytes, fs.readFileSync(dest), label);
      record.problems = res.problems;
      record.sourcePages = res.sourcePages;
      record.sheets = res.sheets;
    } catch (e) {
      record.problems = [`could not re-open download: ${e.message}`];
    }
  } else {
    record.problems = ['no download link'];
  }
  // Judge expectations.
  if (c.expect === 'error' && !error) record.verdict = 'FAIL (expected an error message)';
  else if (c.expect === 'error' && hasDownload) record.verdict = 'FAIL (downloaded despite invalid input)';
  else if (c.expect === 'ok' && error) record.verdict = 'FAIL (unexpected error)';
  else if (c.expect === 'ok' && record.problems.length) record.verdict = 'FAIL (download verification)';
  else if (c.expect === 'ok') record.verdict = 'PASS';
  else record.verdict = 'record';

  // Capture evidence for the protected case and for failures.
  if (c.file === 'protected.pdf' || record.verdict.startsWith('FAIL')) {
    await page.screenshot({ path: `.scratch/pdf-audit/pdf-booklet/case-${label.replace(/[^\w.-]+/g, '_')}.png`, fullPage: false });
  }

  results.push(record);
  // Reset to the empty app state before the next case.
  await page.locator('[data-app-reset]').click().catch(() => {});
  await page.waitForTimeout(400);
}

// Invalid submit with no file.
currentCase = 'no-file-submit';
{
  const form = page.locator('form[data-wb-slug="pdf-booklet"]');
  await form.evaluate((f) => f.requestSubmit());
  await page.waitForTimeout(800);
  const errVisible = await form.locator('[data-wb-error]').isVisible().catch(() => false);
  const error = errVisible ? (await form.locator('[data-wb-error]').textContent()).trim() : '';
  results.push({ label: 'no-file-submit', expect: 'error', error, verdict: error ? 'PASS' : 'FAIL', problems: [] });
  await page.locator('[data-app-reset]').click().catch(() => {});
}

// Replacing a file after a successful run should produce a fresh correct download.
currentCase = 'replace-after-result';
{
  const form = page.locator('form[data-wb-slug="pdf-booklet"]');
  await form.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForTimeout(800);
  await form.locator('[data-wb-run]').click();
  await page.waitForTimeout(2000);
  await form.locator('input[type=file]').setInputFiles(`${CORPUS}/twelve-pages.pdf`);
  await page.waitForTimeout(900);
  const staleDownload = await form.locator('[data-wb-actions] a').count();
  await form.locator('[data-wb-run]').click();
  await page.waitForTimeout(2200);
  const link = form.locator('[data-wb-actions] a').first();
  const dest = `${OUT}/replace-twelve.pdf`;
  let ok = false;
  if (await link.count()) {
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    await download.saveAs(dest);
    const res = await verifyBooklet(fs.readFileSync(`${CORPUS}/twelve-pages.pdf`), fs.readFileSync(dest), 'replace');
    ok = res.problems.length === 0;
    results.push({ label: 'replace-after-result', staleDownloadBeforeRun: staleDownload, verdict: ok ? 'PASS' : 'FAIL', problems: res.problems });
  } else {
    results.push({ label: 'replace-after-result', verdict: 'FAIL (no download after replacing file)', problems: [] });
  }
}

await browser.close();

for (const r of results) {
  const bits = [`${r.verdict.padEnd(34)} ${r.label}`];
  if (r.sourcePages !== undefined) bits.push(`  ${r.sourcePages} source pages -> ${r.sheets} sheets`);
  if (r.error) bits.push(`  error: ${r.error}`);
  if (r.meta) bits.push(`  meta: ${r.meta}`);
  if (r.downloadName) bits.push(`  download: ${r.downloadName} (${r.bytes} bytes)`);
  if (r.problems?.length) bits.push(`  problems: ${r.problems.join(' ; ')}`);
  console.log(bits.join('\n'));
}
console.log('\nCONSOLE LOG:\n' + (consoleLog.length ? consoleLog.join('\n') : '(none)'));
