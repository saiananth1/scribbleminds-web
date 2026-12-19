import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { jpegInfo, unzipEntries } from './helpers.mjs';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const fixtures = `${root}/fixtures`;
await mkdir(`${root}/downloads/controls`, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('requestfailed', (r) => failedRequests.push(`${r.url()} :: ${r.failure()?.errorText}`));

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''}`);
}

async function waitPreviewSettled() {
  await page.locator('.preview-pages .preview-page canvas').first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
}

await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
await page.locator('input[type=file]').waitFor({ state: 'attached' });

// --- Choose PDF via the hero button ---
// (after a file is picked the hero button is hidden, so this happens once)
const [heroChooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF' }).click()]);
check('Choose PDF opens a file chooser', !!heroChooser);
await heroChooser.setFiles(`${corpus}/images.pdf`);
await page.getByRole('button', { name: 'Extract JPEGs' }).waitFor({ state: 'visible', timeout: 20000 });
await waitPreviewSettled();
check('preview renders 2 pages for images.pdf', (await page.locator('.preview-page').count()) === 2, `count=${await page.locator('.preview-page').count()}`);

// --- Zoom controls ---
const zoomLabel = page.locator('[data-zoom-label]');
const labelOf = () => zoomLabel.innerText();
const before = await labelOf();
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForFunction((prev) => document.querySelector('[data-zoom-label]')?.textContent !== prev, before, { timeout: 20000 }).catch(() => {});
const afterIn = await labelOf();
check('zoom in changes label', afterIn !== before, `${before} -> ${afterIn}`);
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForFunction((prev) => document.querySelector('[data-zoom-label]')?.textContent !== prev, afterIn, { timeout: 20000 }).catch(() => {});
const afterOut = await labelOf();
check('zoom out changes label', afterOut !== afterIn, `${afterIn} -> ${afterOut}`);
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForFunction((prev) => document.querySelector('[data-zoom-label]')?.textContent !== prev, afterOut, { timeout: 20000 }).catch(() => {});
const afterFit = await labelOf();
check('Fit changes label back to 100%', afterFit === '100%', `${afterOut} -> ${afterFit}`);

// --- Upload again ---
const [againChooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Upload again' }).click()]);
check('Upload again opens a file chooser', !!againChooser);
await againChooser.setFiles(`${fixtures}/multi-jpeg.pdf`);
await page.locator('[data-generic-meta]').filter({ hasText: 'multi-jpeg.pdf' }).waitFor({ state: 'visible', timeout: 20000 });
await waitPreviewSettled();
check('Upload again replaces the file', await page.locator('[data-generic-meta]').innerText() === 'multi-jpeg.pdf', await page.locator('[data-generic-meta]').innerText());

// --- Run + individual downloads ---
const run = page.getByRole('button', { name: 'Extract JPEGs' });
await run.click();
const links = page.getByRole('link', { name: /Download JPG/ });
await links.first().waitFor({ state: 'visible', timeout: 30000 });
const linkCount = await links.count();
check('multi-jpeg produces 3 download links', linkCount === 3, `count=${linkCount}`);
const zipButton = page.getByRole('button', { name: 'Download all (.zip)' });
check('zip button visible for 3 results', await zipButton.isVisible());

const downloaded = [];
for (let i = 0; i < linkCount; i++) {
  const [d] = await Promise.all([page.waitForEvent('download'), links.nth(i).click()]);
  const p = `${root}/downloads/controls/${d.suggestedFilename()}`;
  await d.saveAs(p);
  const bytes = await readFile(p);
  downloaded.push({ name: d.suggestedFilename(), size: bytes.length, ...jpegInfo(bytes) });
}
check('each extracted file is a valid JPEG with EOI', downloaded.every((d) => d.ok && d.eoi), JSON.stringify(downloaded.map(({ name, size, ok, eoi }) => ({ name, size, ok, eoi }))));
check('extracted dimensions 64x40 / 32x16 / 100x60',
  JSON.stringify(downloaded.map((d) => [d.width, d.height])) === JSON.stringify([[64, 40], [32, 16], [100, 60]]),
  JSON.stringify(downloaded.map((d) => [d.width, d.height, d.components])));
check('filenames stem-image-N.jpg', downloaded.map((d) => d.name).join(',') === 'multi-jpeg-image-1.jpg,multi-jpeg-image-2.jpg,multi-jpeg-image-3.jpg', downloaded.map((d) => d.name).join(','));

const [zipDownload] = await Promise.all([page.waitForEvent('download'), zipButton.click()]);
const zipPath = `${root}/downloads/controls/${zipDownload.suggestedFilename()}`;
await zipDownload.saveAs(zipPath);
const zipBytes = await readFile(zipPath);
const entries = unzipEntries(zipBytes);
check('zip filename ends .zip', /\.zip$/.test(zipDownload.suggestedFilename()), zipDownload.suggestedFilename());
check('zip has 3 entries, all valid JPEGs', entries.length === 3 && entries.every((e) => jpegInfo(e.data).ok), JSON.stringify(entries.map((e) => ({ name: e.name, method: e.method, size: e.size, jpeg: jpegInfo(e.data) }))));
const individual = await Promise.all(downloaded.map((d) => readFile(`${root}/downloads/controls/${d.name}`)));
check('zip entries match individual downloads byte-for-byte', entries.length === 3 && entries.every((e, i) => Buffer.compare(Buffer.from(e.data), individual[i]) === 0));

// --- Related tool links ---
for (const [label, prefix] of [['Compress Image', '/app/'], ['Resize Image', '/app/'], ['Images to PDF', '/app/']]) {
  const link = page.getByRole('link', { name: new RegExp(label) });
  const href = (await link.count()) ? await link.first().getAttribute('href') : null;
  check(`related link ${label}`, !!href, href ?? 'missing');
}

// --- Start over ---
await page.getByRole('button', { name: 'Start over' }).click();
await page.getByRole('button', { name: 'Choose PDF' }).waitFor({ state: 'visible', timeout: 15000 });
check('Start over returns to the picker', await page.getByRole('button', { name: 'Choose PDF' }).isVisible());
check('Start over clears results', (await page.getByRole('link', { name: /Download JPG/ }).count()) === 0);

// --- Reset tool (top-right narrow button) ---
await page.locator('input[type=file]').setInputFiles(`${corpus}/images.pdf`);
await page.getByRole('button', { name: 'Extract JPEGs' }).waitFor({ state: 'visible', timeout: 20000 });
await page.getByRole('button', { name: 'Reset tool' }).click();
await page.getByRole('button', { name: 'Choose PDF' }).waitFor({ state: 'visible', timeout: 15000 });
check('Reset tool returns to the picker', await page.getByRole('button', { name: 'Choose PDF' }).isVisible());

// --- Drag and drop ---
const pdfBase64 = (await readFile(`${corpus}/images.pdf`)).toString('base64');
const dropResult = await page.evaluate(async (b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const file = new File([bytes], 'dropped-images.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const zone = document.querySelector('.drop-zone, [data-drop-zone], .hero-choose')?.closest('form, fieldset, div') ?? document.querySelector('form');
  if (!zone) return 'no zone';
  for (const type of ['dragenter', 'dragover', 'drop']) zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  return zone.className || zone.tagName;
}, pdfBase64);
await page.waitForTimeout(1500);
const dropAccepted = (await page.locator('[data-generic-meta]').filter({ hasText: 'dropped-images.pdf' }).count()) > 0;
check('drag-and-drop selects a PDF', dropAccepted, `zone=${dropResult}`);
await page.screenshot({ path: `${root}/shots/controls-drop.png`, fullPage: true });

// --- Invalid inputs ---
async function invalidInput(name, files, expected = /./) {
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').waitFor({ state: 'attached' });
  await page.locator('input[type=file]').setInputFiles(files);
  await page.waitForTimeout(700);
  const errorText = await page.locator('[data-error]').first().innerText().catch(() => '');
  const runPresent = (await page.getByRole('button', { name: 'Extract JPEGs' }).count()) > 0;
  check(`invalid input: ${name}`, !!errorText && !runPresent && expected.test(errorText), errorText.replace(/\s+/g, ' ').slice(0, 160));
}
await invalidInput('text file', `${corpus}/unicode.txt`, /not a supported file type/);
await invalidInput('empty file', `${corpus}/empty.csv`, /empty/);
await invalidInput('two PDFs at once', [`${corpus}/images.pdf`, `${corpus}/one-page.pdf`], /at most 1 file/);

const big = Buffer.concat([await readFile(`${corpus}/images.pdf`), Buffer.alloc(21 * 1024 * 1024, 0x20)]);
const bigPath = `${root}/fixtures/oversized.pdf`;
await writeFile(bigPath, big);
await invalidInput('oversized PDF (21MB)', bigPath, /20 MB/);

// not-a-pdf passed through the picker
await invalidInput('not-a-pdf.pdf (via picker)', `${corpus}/not-a-pdf.pdf`, /not a readable PDF/);

// --- 101-page PDF ---
await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
await page.locator('input[type=file]').setInputFiles(`${fixtures}/hundred-one-pages.pdf`);
const run101 = page.getByRole('button', { name: 'Extract JPEGs' });
await run101.waitFor({ state: 'visible', timeout: 30000 });
await run101.click();
const err101 = page.locator('[data-error]').first();
await err101.waitFor({ state: 'visible', timeout: 60000 });
check('101-page PDF reports the page limit', /no more than 100 pages/.test(await err101.innerText()), await err101.innerText());

await page.screenshot({ path: `${root}/shots/controls-final.png`, fullPage: true });
await writeFile(`${root}/controls-results.json`, JSON.stringify({ checks, consoleErrors, pageErrors, failedRequests }, null, 2));
console.log('CONSOLE ERRORS:', consoleErrors);
console.log('PAGE ERRORS:', pageErrors);
console.log('FAILED REQUESTS:', failedRequests);
await browser.close();
