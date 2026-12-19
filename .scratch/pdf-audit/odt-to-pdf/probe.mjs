// Audit probe for odt-to-pdf: invalid inputs, valid conversion, every control,
// download verification, console/network capture, desktop + mobile layout.
// Usage: node probe.mjs
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
await mkdir(`${ROOT}downloads`, { recursive: true });
await mkdir(`${ROOT}shots`, { recursive: true });

const ODT_MIME = 'application/vnd.oasis.opendocument.text';
const CONVERT_TIMEOUT = 540_000;

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [], posts: [] };
page.on('console', (msg) => log.console.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', (err) => log.pageErrors.push(String(err)));
page.on('requestfailed', (req) => log.failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
page.on('response', (res) => { if (res.status() >= 400) log.httpErrors.push(`${res.status()} ${res.url()}`); });
page.on('request', (req) => { if (req.method() === 'POST') log.posts.push(`${req.method()} ${req.url()}`); });

const steps = [];
function step(name, detail) {
  steps.push({ name, detail });
  console.log(`\n## ${name}\n${typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2)}`);
}

async function choose(name, buffer, mimeType = ODT_MIME) {
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer });
}
async function chooseViaButton(name, buffer, mimeType = ODT_MIME) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODT', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function uploadAgain(name, buffer, mimeType = ODT_MIME) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again', exact: true }).first().click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function dropFile(name, buffer, mimeType = ODT_MIME) {
  const dt = await page.evaluateHandle(({ name, mimeType, bytes }) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], name, { type: mimeType }));
    return data;
  }, { name, mimeType, bytes: [...buffer] });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
}
async function resetTool() {
  await page.locator('[data-app-reset]').click();
  await page.locator('[data-generic-workspace]').waitFor({ state: 'hidden' });
}
async function textOf(selector) {
  return (await page.locator(selector).first().innerText().catch(() => '')).trim();
}
async function groupError() { return textOf('[data-group-error]'); }
async function summaryError() { return textOf('[data-error]'); }

async function runAndWaitError(label) {
  await page.locator('[data-run]').click();
  await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: CONVERT_TIMEOUT });
  return {
    label,
    summaryError: await summaryError(),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    downloadLinks: await page.getByRole('link', { name: /Download PDF/ }).count(),
  };
}

async function waitForDownloadLink(timeout = CONVERT_TIMEOUT) {
  const link = page.getByRole('link', { name: 'Download PDF notes.pdf', exact: true });
  const started = Date.now();
  const samples = [];
  let last = '';
  while (Date.now() - started < timeout) {
    if (await link.isVisible().catch(() => false)) return { link, samples, seconds: Math.round((Date.now() - started) / 1000) };
    const status = await textOf('[data-status]');
    if (status && status !== last) { samples.push(`${Math.round((Date.now() - started) / 1000)}s: ${status}`); last = status; }
    const err = await summaryError();
    if (err) throw new Error(`conversion error after ${Math.round((Date.now() - started) / 1000)}s: ${err}`);
    await page.waitForTimeout(5000);
  }
  throw new Error(`download link not visible after ${timeout}ms; samples=${samples.join(' | ')} status=${last}`);
}

async function measure(label) {
  const data = await page.evaluate(() => {
    const visible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [role=button]')]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 100);
        return { tag: el.tagName.toLowerCase(), text, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), disabled: el.disabled ?? undefined };
      });
    const doc = document.documentElement;
    const overflowX = doc.scrollWidth > window.innerWidth;
    const vw = window.innerWidth;
    const clipped = [...document.querySelectorAll('body *')].filter(visible).map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => !el.closest('.visually-hidden, .skip') && (r.right > vw + 1 || r.left < -1))
      .map(({ el, r }) => ({ tag: el.tagName.toLowerCase(), cls: el.className?.toString?.().slice(0, 60), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) }))
      .slice(0, 20);
    const overlaps = [];
    for (let i = 0; i < interactive.length; i++) {
      for (let j = i + 1; j < interactive.length; j++) {
        const a = interactive[i], b = interactive[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 2 && oy > 2) overlaps.push(`${a.tag} "${a.text}" <> ${b.tag} "${b.text}" overlap ${ox}x${oy}`);
      }
    }
    const clippedText = [...document.querySelectorAll('body *')].filter(visible).filter((el) => {
      if (el.closest('.visually-hidden, .skip')) return false;
      const s = getComputedStyle(el);
      return /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0 && (el.textContent || '').trim();
    }).map((el) => ({ tag: el.tagName.toLowerCase(), cls: el.className?.toString?.().slice(0, 60), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60) })).slice(0, 20);
    const hiddenOverflow = [...document.querySelectorAll('body *')].filter(visible).filter((el) => {
      if (el.closest('.visually-hidden, .skip')) return false;
      const s = getComputedStyle(el);
      return /hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
    }).map((el) => ({ tag: el.tagName.toLowerCase(), cls: el.className?.toString?.().slice(0, 60), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60) })).slice(0, 20);
    return { viewport: { w: window.innerWidth, h: window.innerHeight }, overflowX, docScrollWidth: doc.scrollWidth, interactive, clipped, overlaps, clippedText, hiddenOverflow };
  });
  await page.screenshot({ path: `${ROOT}shots/${label}.png`, fullPage: true });
  step(`layout ${label}`, { viewport: data.viewport, overflowX: data.overflowX, docScrollWidth: data.docScrollWidth, clipped: data.clipped, overlaps: data.overlaps, clippedText: data.clippedText, hiddenOverflow: data.hiddenOverflow, controls: data.interactive.map((c) => `${c.tag}[${c.text}]${c.disabled ? '(disabled)' : ''}`) });
  return data;
}

async function readPdfText(path) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  let done = false;
  try {
    const pdf = await task.promise;
    const out = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      out.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    done = true;
    return out;
  } finally {
    if (done) await task.destroy();
  }
}

async function saveDownload(download, path) {
  await download.saveAs(path);
  return readFile(path);
}

try {
  // ---------------- APP DESKTOP ----------------
  await page.goto(`${BASE}/app/odt-to-pdf/`, { waitUntil: 'networkidle' });
  step('goto app', { url: page.url(), title: await page.title(), crossOriginIsolated: await page.evaluate(() => self.crossOriginIsolated) });
  await measure('app-desktop-initial');

  // ---------------- INVALID INPUTS: wrong type at pick time ----------------
  const wrongType = [
    ['notes.txt', Buffer.from('plain text is not a document'), 'text/plain'],
    ['simple-3p.pdf', await readFile(`${CORPUS}/simple-3p.pdf`), 'application/pdf'],
    ['corrupt.pdf', await readFile(`${CORPUS}/corrupt.pdf`), 'application/pdf'],
    ['zero-byte.pdf', await readFile(`${CORPUS}/zero-byte.pdf`), 'application/pdf'],
    ['not-a-pdf.pdf', await readFile(`${CORPUS}/not-a-pdf.pdf`), 'application/pdf'],
    ['protected.pdf', await readFile(`${CORPUS}/protected.pdf`), 'application/pdf'],
    ['rich.html', await readFile(`${CORPUS}/rich.html`), 'text/html'],
  ];
  for (const [name, buffer, mime] of wrongType) {
    await choose(name, buffer, mime);
    step(`wrong type ${name}`, { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible() });
  }

  // oversize .odt
  await choose('big.odt', Buffer.alloc(11 * 1024 * 1024, 0), ODT_MIME);
  step('oversize big.odt (11 MB)', { groupError: await groupError() });
  // zero byte .odt
  await choose('zero-byte.odt', Buffer.alloc(0), ODT_MIME);
  step('empty zero-byte.odt', { groupError: await groupError() });
  // two files at once (max 1) via drop zone: DataTransfer can carry both
  const odt = await readFile(`${FIX}/notes.odt`);
  {
    const dt = await page.evaluateHandle(({ bytes }) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(bytes)], 'notes.odt', { type: 'application/vnd.oasis.opendocument.text' }));
      data.items.add(new File([Uint8Array.from(bytes)], 'notes-copy.odt', { type: 'application/vnd.oasis.opendocument.text' }));
      return data;
    }, { bytes: [...odt] });
    await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
  }
  step('two files at once (drop)', { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible() });

  // ---------------- INVALID BYTES NAMED .odt ----------------
  // fake .odt, not a zip -> invalid before engine
  await choose('fake.odt', Buffer.from('not a zip package at all'), ODT_MIME);
  step('fake.odt selected', { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(), runDisabled: await page.locator('[data-run]').isDisabled(), selection: await textOf('[data-selection]') });
  step('fake.odt converted', await runAndWaitError('fake.odt'));

  // corpus files renamed .odt (package/magic check path)
  const renamed = [
    ['simple-3p.odt', `${CORPUS}/simple-3p.pdf`],
    ['corrupt.odt', `${CORPUS}/corrupt.pdf`],
    ['not-a-pdf.odt', `${CORPUS}/not-a-pdf.pdf`],
    ['protected.odt', `${CORPUS}/protected.pdf`],
    ['rich.odt', `${CORPUS}/rich.html`],
  ];
  for (const [name, path] of renamed) {
    await uploadAgain(name, await readFile(path), ODT_MIME);
    step(`${name} converted`, await runAndWaitError(name));
  }
  // zero-byte renamed .odt -> pick-time empty
  await uploadAgain('zero-byte.odt', Buffer.alloc(0), ODT_MIME);
  step('zero-byte.odt via Upload again', { groupError: await groupError() });

  // ---------------- VALID CONVERSION ----------------
  await uploadAgain('notes.odt', odt, ODT_MIME);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  step('notes.odt selected via Upload again', {
    workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
    runDisabled: await page.locator('[data-run]').isDisabled(),
    runLabel: await textOf('[data-run]'),
    previewMeta: await textOf('[data-generic-meta]'),
  });
  await measure('app-desktop-selected');

  // preview zoom controls
  const toolbarText = () => textOf('.preview-toolbar');
  const zoomBefore = await toolbarText();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoomIn = await toolbarText();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  const zoomOut = await toolbarText();
  await page.getByRole('button', { name: 'Fit to width' }).click();
  const zoomFit = await toolbarText();
  step('preview zoom controls', { zoomBefore, zoomIn, zoomOut, zoomFit });

  await page.locator('[data-run]').click();
  const { samples, seconds } = await waitForDownloadLink();
  step('conversion finished', { seconds, statusSamples: samples, status: await textOf('[data-status]'), readyTitle: await textOf('[data-pdf-ready] .wb-stamp-title'), readyMeta: await textOf('[data-pdf-ready] .wb-stamp-meta'), runVisible: await page.locator('[data-run]').isVisible() });
  await measure('app-desktop-results');

  const link = page.getByRole('link', { name: 'Download PDF notes.pdf', exact: true });
  const linkInfo = await link.evaluate((a) => ({ text: a.textContent, aria: a.getAttribute('aria-label'), download: a.getAttribute('download'), href: a.getAttribute('href')?.slice(0, 30) }));
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const pdfPath = `${ROOT}downloads/notes.pdf`;
  const bytes = await saveDownload(download, pdfPath);
  const pdfDoc = await PDFDocument.load(bytes);
  const pages = await readPdfText(pdfPath);
  step('downloaded notes.pdf', {
    linkInfo,
    suggestedFilename: download.suggestedFilename(),
    header: bytes.subarray(0, 8).toString(),
    size: bytes.length,
    pdfLibPageCount: pdfDoc.getPageCount(),
    pdfjsPages: pages.length,
    pageTexts: pages,
    hasTitle: pages.join(' ').includes('Scribbleminds ODT Notes'),
    hasSummary: pages.join(' ').includes('summary line'),
    hasTable: pages.join(' ').includes('Reyes, Amelia') && pages.join(' ').includes('Lisbon'),
  });

  // ---------------- RESULT CARD CONTROLS ----------------
  const dlChevron = page.getByRole('button', { name: 'Download options for notes.pdf' });
  await dlChevron.click();
  step('download options menu open', {
    expanded: await dlChevron.getAttribute('aria-expanded'),
    items: await page.locator('[data-compress-download-menu] [role=menuitem]').allInnerTexts(),
  });
  await page.keyboard.press('Escape');
  step('download options menu after Escape', { hidden: await page.locator('[data-compress-download-menu]').isHidden(), expanded: await dlChevron.getAttribute('aria-expanded') });

  const exportBtn = page.getByRole('button', { name: 'Export As' });
  await exportBtn.click();
  step('export menu open', { items: await page.locator('[data-compress-export-menu] [role=menuitem]').allInnerTexts() });
  const [jpgDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-export-menu] [role=menuitem]').filter({ hasText: 'Image (.jpg)' }).click()]);
  const jpgBytes = await saveDownload(jpgDl, `${ROOT}downloads/notes-export.jpg`);
  step('export jpg', { filename: jpgDl.suggestedFilename(), magic: jpgBytes.subarray(0, 3).toString('hex'), size: jpgBytes.length, status: await textOf('[data-status]') });

  await exportBtn.click();
  const [pngDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-export-menu] [role=menuitem]').filter({ hasText: 'Image (.png)' }).click()]);
  const pngBytes = await saveDownload(pngDl, `${ROOT}downloads/notes-export.png`);
  step('export png', { filename: pngDl.suggestedFilename(), magic: pngBytes.subarray(0, 8).toString('hex'), size: pngBytes.length, status: await textOf('[data-status]') });

  await page.getByRole('button', { name: 'Print result notes.pdf' }).click();
  const printStarted = Date.now();
  while (Date.now() - printStarted < 30_000) {
    const status = await textOf('[data-status]');
    const err = await summaryError();
    if (err.includes('could not be printed') || status.includes('Print dialog requested') || status.includes('could not be printed')) break;
    await page.waitForTimeout(1000);
  }
  step('print button', { seconds: Math.round((Date.now() - printStarted) / 1000), status: await textOf('[data-status]'), error: await summaryError(), printRootPresent: await page.locator('[data-pdf-print-root]').count() });

  const tilesBefore = await page.locator('.compress-continue-list li').count();
  await page.getByRole('button', { name: 'Show more' }).click();
  const tilesAfter = await page.locator('.compress-continue-list li').count();
  const showLabel = await textOf('.compress-continue-toggle');
  await page.getByRole('button', { name: 'Show less' }).click();
  const tilesCollapsed = await page.locator('.compress-continue-list li').count();
  step('show more/less', { tilesBefore, tilesAfter, showLabel, tilesCollapsed });

  const continueHref = await page.getByRole('link', { name: 'Continue in Merge' }).getAttribute('href');
  const continuePage = await context.newPage();
  const continueResponse = await continuePage.goto(BASE + continueHref, { waitUntil: 'domcontentloaded' });
  step('continue in Merge link target', { href: continueHref, status: continueResponse?.status(), title: await continuePage.title() });
  await continuePage.close();

  // ---------------- MOBILE LAYOUT OF RESULTS ----------------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await measure('app-mobile-results');
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ---------------- START OVER, RECONVERT, DELETE RESULT ----------------
  await page.getByRole('button', { name: 'Start over', exact: true }).click();
  step('after start over', {
    status: await textOf('[data-status]'),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    chooseVisible: await page.getByRole('button', { name: 'Choose ODT', exact: true }).isVisible(),
  });
  await choose('notes.odt', odt, ODT_MIME);
  await page.locator('[data-run]').click();
  const second = await waitForDownloadLink();
  step('second conversion after start over (engine reuse)', { seconds: second.seconds, samples: second.samples });
  await page.getByRole('button', { name: 'Delete result' }).click();
  step('after Delete result', {
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
  });

  // ---------------- DROP ZONE + CLEAR + RESET ----------------
  await dropFile('notes.odt', odt, ODT_MIME);
  step('dropped notes.odt', {
    workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
    runDisabled: await page.locator('[data-run]').isDisabled(),
    previewMeta: await textOf('[data-generic-meta]'),
  });
  await page.locator('[data-clear]').click();
  step('after Clear selection', {
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
  });
  await dropFile('notes.odt', odt, ODT_MIME);
  await resetTool();
  step('after Reset tool', {
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
    chooseVisible: await page.getByRole('button', { name: 'Choose ODT', exact: true }).isVisible(),
  });

  // ---------------- ENGINE-INVALID ZIP NAMED .odt (engine warm) ----------------
  await choose('mixed.odt', await readFile(`${FIX}/mixed.zip`), ODT_MIME);
  await page.locator('[data-run]').click();
  const startedZip = Date.now();
  await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: CONVERT_TIMEOUT });
  step('ZIP-not-ODT mixed.odt converted', {
    seconds: Math.round((Date.now() - startedZip) / 1000),
    summaryError: await summaryError(),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    downloadLinks: await page.getByRole('link', { name: /Download PDF/ }).count(),
  });
  await resetTool();

  // ---------------- MOBILE VIEWPORT: PICKER + WORKSPACE ----------------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await measure('app-mobile-initial');
  await choose('notes.odt', odt, ODT_MIME);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await measure('app-mobile-selected');
  await resetTool();

  // ---------------- LANDING ----------------
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/pdf-tools/odt-to-pdf/`, { waitUntil: 'networkidle' });
  await measure('landing-desktop');
  const faq = page.locator('main details').first();
  const faqBefore = await faq.evaluate((d) => d.open);
  await faq.locator('summary').first().click();
  const faqAfter = await faq.evaluate((d) => d.open);
  step('landing FAQ toggle', { faqBefore, faqAfter });
  await chooseViaButton('notes.odt', odt, ODT_MIME);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  step('landing Choose ODT', {
    url: page.url(),
    workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
    runLabel: await textOf('[data-run]'),
    uploadAgainVisible: await page.getByRole('button', { name: 'Upload again', exact: true }).isVisible(),
    appResetVisible: await page.locator('[data-app-reset]').isVisible(),
    clearVisible: await page.locator('[data-clear]').isVisible().catch(() => false),
  });
  await measure('landing-desktop-selected');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/pdf-tools/odt-to-pdf/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await measure('landing-mobile');

  await writeFile(`${ROOT}report.json`, JSON.stringify({ steps, log }, null, 2));
  step('log summary', {
    consoleErrors: log.console.filter((m) => m.startsWith('[error]')),
    consoleWarnings: log.console.filter((m) => m.startsWith('[warning]')),
    pageErrors: log.pageErrors,
    failedRequests: log.failedRequests,
    httpErrors: log.httpErrors,
    posts: log.posts,
  });
  console.log('\nDONE');
} catch (error) {
  console.log('\nERROR', String(error).slice(0, 2000));
  await page.screenshot({ path: `${ROOT}shots/error.png`, fullPage: true }).catch(() => {});
  await writeFile(`${ROOT}report.json`, JSON.stringify({ steps, log, error: String(error) }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
