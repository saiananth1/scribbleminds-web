// Full audit probe for ods-to-pdf: client validation, valid conversion,
// every visible control, invalid corpus inputs, download verification,
// console/pageerror/network capture, desktop (1440x1000) and mobile (390x844) layout.
// Usage: node probe-audit.mjs
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const ODS_MIME = 'application/vnd.oasis.opendocument.spreadsheet';
const CONVERT_TIMEOUT = 540_000;
await mkdir(`${ROOT}downloads`, { recursive: true });
await mkdir(`${ROOT}shots`, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [], posts: [] };
page.on('console', (msg) => log.console.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', (err) => log.pageErrors.push(String(err)));
page.on('requestfailed', (req) => log.failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
page.on('response', (res) => { if (res.status() >= 400) log.httpErrors.push(`${res.status()} ${res.url()}`); });
page.on('request', (req) => { if (req.method() === 'POST') log.posts.push(`${req.method()} ${req.url()}`); });

const ENGINE_NOISE = /warn:|\[LOK|\[Worker\]|\[LOK Worker\]|Progress tracking|Setting up Module|locateFile|SAL_LOG|not configured yet|no OpenSSL|signature information|FloatingWindow|DrawViewShell|CustomAnimationPreset|Unipoll|glyf/;
const appConsole = () => log.console.filter((m) => !ENGINE_NOISE.test(m));
const steps = [];
function step(name, detail) {
  steps.push({ name, detail });
  console.log(`\n## ${name}\n${typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2)}`);
}
const findings = [];
function finding(title, detail) {
  findings.push({ title, ...detail });
  console.log(`\n!!! FINDING: ${title}\n${JSON.stringify(detail, null, 2)}`);
}

async function textOf(selector) {
  return (await page.locator(selector).first().innerText().catch(() => '')).trim();
}
const groupError = () => textOf('[data-group-error]');
const summaryError = () => textOf('[data-error]');
const runDisabled = () => page.locator('[data-run]').isDisabled();
const workspaceVisible = () => page.locator('[data-generic-workspace]').isVisible();

async function choose(name, buffer, mimeType = ODS_MIME) {
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer });
}
async function chooseViaButton(name, buffer, mimeType = ODS_MIME) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODS', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function uploadAgain(name, buffer, mimeType = ODS_MIME) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function dropFile(name, buffer, mimeType = ODS_MIME) {
  return dropFiles([{ name, buffer, mimeType }]);
}
async function dropFiles(items) {
  const dt = await page.evaluateHandle((items) => {
    const data = new DataTransfer();
    for (const { name, mimeType, bytes } of items) data.items.add(new File([Uint8Array.from(bytes)], name, { type: mimeType }));
    return data;
  }, items.map(({ name, buffer, mimeType }) => ({ name, mimeType, bytes: [...buffer] })));
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
}
async function resetTool() {
  await page.locator('[data-app-reset]').click();
  await page.locator('[data-generic-workspace]').waitFor({ state: 'hidden' });
}

// Wait for either a Download PDF link, an error alert, or timeout.
async function waitOutcome(timeout = CONVERT_TIMEOUT) {
  const link = page.getByRole('link', { name: /^Download PDF/ });
  const started = Date.now();
  const samples = [];
  let last = '';
  while (Date.now() - started < timeout) {
    if (await link.first().isVisible().catch(() => false)) {
      return { kind: 'download', seconds: Math.round((Date.now() - started) / 1000), samples };
    }
    const err = await summaryError();
    if (err) return { kind: 'error', message: err, seconds: Math.round((Date.now() - started) / 1000), samples };
    const status = await textOf('[data-status]');
    if (status && status !== last) { samples.push(`${Math.round((Date.now() - started) / 1000)}s: ${status}`); last = status; }
    await page.waitForTimeout(4000);
  }
  return { kind: 'timeout', seconds: Math.round((Date.now() - started) / 1000), samples, status: last };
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
        return { el, tag: el.tagName.toLowerCase(), text, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), disabled: el.disabled ?? undefined };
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
    // For overlapping pairs, decide whether the overlap actually blocks a click
    // (sticky header layered above content is normal; occlusion is not).
    const occlusion = [];
    for (let i = 0; i < interactive.length; i++) {
      for (let j = i + 1; j < interactive.length; j++) {
        const a = interactive[i], b = interactive[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox <= 2 || oy <= 2) continue;
        const probe = (item) => {
          const r = item.el.getBoundingClientRect();
          const x = Math.max(0, Math.min(window.innerWidth - 1, r.left + r.width / 2));
          const y = Math.max(0, Math.min(window.innerHeight - 1, r.top + r.height / 2));
          const top = document.elementFromPoint(x, y);
          if (!top) return 'none';
          return item.el === top || item.el.contains(top) || top.contains(item.el) ? 'reachable' : `covered by ${top.tagName.toLowerCase()}.${top.className?.toString?.().slice(0, 40)}`;
        };
        occlusion.push({ pair: `${a.text} <> ${b.text}`, a: probe(a), b: probe(b) });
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
    return { viewport: { w: window.innerWidth, h: window.innerHeight }, overflowX, docScrollWidth: doc.scrollWidth, interactive: interactive.map(({ tag, text, disabled }) => `${tag}[${text}]${disabled ? '(disabled)' : ''}`), clipped, overlaps, occlusion, clippedText, hiddenOverflow };
  });
  await page.screenshot({ path: `${ROOT}shots/${label}.png`, fullPage: true });
  step(`layout ${label}`, {
    viewport: data.viewport, overflowX: data.overflowX, docScrollWidth: data.docScrollWidth,
    clipped: data.clipped, overlaps: data.overlaps, occlusion: data.occlusion,
    clippedText: data.clippedText, hiddenOverflow: data.hiddenOverflow, controls: data.interactive,
  });
  return data;
}

async function readPdfText(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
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
  // ================= A. APP DESKTOP INITIAL =================
  await page.goto(`${BASE}/app/ods-to-pdf/`, { waitUntil: 'networkidle' });
  step('goto app', { url: page.url(), title: await page.title(), crossOriginIsolated: await page.evaluate(() => self.crossOriginIsolated), robots: await page.locator('meta[name=robots]').getAttribute('content').catch(() => null) });
  await measure('app-desktop-initial');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await measure('app-mobile-initial');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(300);

  // ================= B. CLIENT-SIDE VALIDATION =================
  await page.locator('input[type=file]').first().setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('plain text is not a spreadsheet') });
  step('wrong type notes.txt', { groupError: await groupError(), workspaceVisible: await workspaceVisible() });
  await choose('zero-byte.pdf', await readFile(`${CORPUS}/zero-byte.pdf`), 'application/pdf');
  step('wrong type zero-byte.pdf', { groupError: await groupError() });
  await choose('big.ods', Buffer.alloc(11 * 1024 * 1024, 0), ODS_MIME);
  step('oversize big.ods (11 MB)', { groupError: await groupError() });
  await choose('zero-byte.ods', Buffer.alloc(0), ODS_MIME);
  step('empty zero-byte.ods', { groupError: await groupError() });
  const ledger = await readFile(`${FIX}/ledger.ods`);
  await dropFiles([
    { name: 'ledger.ods', buffer: ledger, mimeType: ODS_MIME },
    { name: 'ledger-copy.ods', buffer: ledger, mimeType: ODS_MIME },
  ]);
  step('two files dropped at once', { groupError: await groupError(), workspaceVisible: await workspaceVisible() });

  // ================= C. KEYBOARD CHOOSE + WORKSPACE =================
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODS', exact: true }).focus();
  await page.keyboard.press('Enter');
  await (await picker).setFiles({ name: 'ledger.ods', mimeType: ODS_MIME, buffer: ledger });
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(1200);
  step('keyboard choose ledger.ods', {
    workspaceVisible: await workspaceVisible(),
    runDisabled: await runDisabled(),
    runLabel: await textOf('[data-run]'),
    meta: await textOf('[data-generic-meta]'),
    previewText: (await textOf('[data-generic-preview]')).replace(/\s+/g, ' ').slice(0, 300),
    clearVisible: await page.locator('[data-clear]').isVisible().catch(() => false),
    uploadAgainVisible: await page.getByRole('button', { name: 'Upload again', exact: true }).isVisible(),
    resetVisible: await page.locator('[data-app-reset]').isVisible(),
  });
  await measure('app-desktop-selected');

  // Preview zoom controls
  const zoomLabel = () => textOf('[data-zoom-label]');
  const zoomBefore = await zoomLabel();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoomIn = await zoomLabel();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  const zoomOut = await zoomLabel();
  await page.getByRole('button', { name: 'Fit to width' }).click();
  const zoomFit = await zoomLabel();
  step('preview zoom controls', { zoomBefore, zoomIn, zoomOut, zoomFit });

  // ================= D. VALID CONVERSION =================
  await page.locator('[data-run]').click();
  const outcome = await waitOutcome();
  step('conversion outcome', outcome);
  if (outcome.kind !== 'download') throw new Error(`valid conversion did not produce a download link: ${JSON.stringify(outcome)}`);
  step('conversion finished', {
    seconds: outcome.seconds, statusSamples: outcome.samples,
    status: await textOf('[data-status]'),
    readyTitle: await textOf('[data-pdf-ready] .wb-stamp-title'),
    readyMeta: await textOf('[data-pdf-ready] .wb-stamp-meta'),
    runVisible: await page.locator('[data-run]').isVisible().catch(() => false),
  });
  await measure('app-desktop-results');

  const link = page.getByRole('link', { name: 'Download PDF ledger.pdf', exact: true });
  const linkInfo = await link.evaluate((a) => ({ text: a.textContent, aria: a.getAttribute('aria-label'), download: a.getAttribute('download'), href: a.getAttribute('href')?.slice(0, 30) }));
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const pdfPath = `${ROOT}downloads/ledger.pdf`;
  const bytes = await saveDownload(download, pdfPath);
  const pdfDoc = await PDFDocument.load(bytes);
  const pages = await readPdfText(bytes);
  const pdfText = pages.join('\n');
  step('downloaded ledger.pdf', {
    linkInfo,
    suggestedFilename: download.suggestedFilename(),
    header: bytes.subarray(0, 8).toString(),
    size: bytes.length,
    pdfLibPageCount: pdfDoc.getPageCount(),
    pdfjsPages: pages.length,
    pageTexts: pages,
    hasLedger: pdfText.includes('Ledger'),
    hasPaper: pdfText.includes('Paper'),
    hasInk: pdfText.includes('Ink'),
    has40: /(^|\D)40(\D|$)/.test(pdfText),
    has50: /(^|\D)50(\D|$)/.test(pdfText),
    hasFormulaText: pdfText.includes('=[.B3]*10') || pdfText.includes('=[.B4]*25'),
  });
  if (download.suggestedFilename() !== 'ledger.pdf') finding('Download filename differs from source stem', { expected: 'ledger.pdf', actual: download.suggestedFilename() });
  if (pdfDoc.getPageCount() !== 1) finding('Unexpected page count for ledger.ods', { expected: 1, actual: pdfDoc.getPageCount() });
  if (!pdfText.includes('Ledger') || !pdfText.includes('Paper') || !pdfText.includes('Ink')) finding('Sheet text missing from converted PDF', { text: pdfText });
  if (!/(^|\D)40(\D|$)/.test(pdfText) || !/(^|\D)50(\D|$)/.test(pdfText)) finding('Formula results missing from converted PDF', { text: pdfText });

  // ================= E. RESULT CONTROLS =================
  const dlChevron = page.getByRole('button', { name: 'Download options for ledger.pdf' });
  await dlChevron.click();
  step('download options menu open', { expanded: await dlChevron.getAttribute('aria-expanded'), items: await page.locator('[data-compress-download-menu] [role=menuitem]').allInnerTexts() });
  await page.keyboard.press('Escape');
  step('download options menu after Escape', { hidden: await page.locator('[data-compress-download-menu]').isHidden(), expanded: await dlChevron.getAttribute('aria-expanded') });

  const exportBtn = page.getByRole('button', { name: 'Export As' });
  await exportBtn.click();
  step('export menu open', { items: await page.locator('[data-compress-export-menu] [role=menuitem]').allInnerTexts() });
  const [jpgDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-export-menu] [role=menuitem]').filter({ hasText: 'Image (.jpg)' }).click()]);
  const jpgBytes = await saveDownload(jpgDl, `${ROOT}downloads/ledger-export.jpg`);
  step('export jpg', { filename: jpgDl.suggestedFilename(), magic: jpgBytes.subarray(0, 3).toString('hex'), size: jpgBytes.length, status: await textOf('[data-status]') });
  await exportBtn.click();
  const [pngDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-export-menu] [role=menuitem]').filter({ hasText: 'Image (.png)' }).click()]);
  const pngBytes = await saveDownload(pngDl, `${ROOT}downloads/ledger-export.png`);
  step('export png', { filename: pngDl.suggestedFilename(), magic: pngBytes.subarray(0, 8).toString('hex'), size: pngBytes.length, status: await textOf('[data-status]') });

  await page.getByRole('button', { name: 'Print result ledger.pdf' }).click();
  const printStarted = Date.now();
  let printStatus = '';
  while (Date.now() - printStarted < 30_000) {
    printStatus = await textOf('[data-status]');
    const err = await summaryError();
    if (err || /Print dialog requested|printed|could not be printed/.test(printStatus)) break;
    await page.waitForTimeout(1000);
  }
  step('print button', { seconds: Math.round((Date.now() - printStarted) / 1000), status: printStatus, error: await summaryError(), printRootPresent: await page.locator('[data-pdf-print-root]').count() });

  const tilesBefore = await page.locator('.compress-continue-list li').count();
  await page.getByRole('button', { name: 'Show more' }).click();
  const tilesAfter = await page.locator('.compress-continue-list li').count();
  const showLabel = await textOf('.compress-continue-toggle');
  await page.getByRole('button', { name: 'Show less' }).click();
  const tilesCollapsed = await page.locator('.compress-continue-list li').count();
  step('show more/less', { tilesBefore, tilesAfter, showLabel, tilesCollapsed });

  const continueHref = await page.getByRole('link', { name: /^Continue in / }).first().getAttribute('href');
  const continueName = await page.getByRole('link', { name: /^Continue in / }).first().innerText();
  const continuePage = await context.newPage();
  const continueResponse = await continuePage.goto(BASE + continueHref, { waitUntil: 'domcontentloaded' });
  step('continue link target', { label: continueName, href: continueHref, status: continueResponse?.status(), title: await continuePage.title() });
  await continuePage.close();

  // ================= F. MOBILE RESULTS =================
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await measure('app-mobile-results');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(300);

  // ================= G. START OVER / RECONVERT / DELETE =================
  await page.getByRole('button', { name: 'Start over', exact: true }).click();
  step('after start over', {
    status: await textOf('[data-status]'),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    chooseVisible: await page.getByRole('button', { name: 'Choose ODS', exact: true }).isVisible(),
  });
  await choose('ledger.ods', ledger);
  await page.locator('[data-run]').click();
  const second = await waitOutcome();
  step('second conversion after start over (engine reuse)', second);
  await page.getByRole('button', { name: 'Delete result' }).click();
  step('after Delete result', {
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
  });

  // ================= H. DROP ZONE + RESET =================
  await dropFile('ledger.ods', ledger);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  step('dropped ledger.ods', { workspaceVisible: await workspaceVisible(), runDisabled: await runDisabled(), meta: await textOf('[data-generic-meta]') });
  await resetTool();
  step('after Reset tool', {
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
    chooseVisible: await page.getByRole('button', { name: 'Choose ODS', exact: true }).isVisible(),
  });

  // ================= I. INVALID CORPUS INPUTS (engine warm) =================
  const invalidInputs = [
    ['simple-3p.pdf', `${CORPUS}/simple-3p.pdf`],
    ['corrupt.pdf', `${CORPUS}/corrupt.pdf`],
    ['zero-byte.pdf', `${CORPUS}/zero-byte.pdf`],
    ['not-a-pdf.pdf', `${CORPUS}/not-a-pdf.pdf`],
    ['protected.pdf', `${CORPUS}/protected.pdf`],
    ['rich.html', `${CORPUS}/rich.html`],
    ['wide-200.csv', `${CORPUS}/wide-200.csv`],
    ['mixed.zip (zip that is not an ODS)', `${FIX}/mixed.zip`],
  ];
  for (const [label, path] of invalidInputs) {
    const renamed = `${label.replace(/[ ()].*$/, '')}.ods`;
    if (await workspaceVisible()) await uploadAgain(renamed, await readFile(path));
    else await choose(renamed, await readFile(path));
    if (!(await workspaceVisible())) {
      const rejected = { kind: 'client-rejected', groupError: await groupError(), workspaceVisible: false };
      step(`invalid ${label} as ${renamed}`, rejected);
      continue;
    }
    await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
    await page.locator('[data-run]').click();
    const result = await waitOutcome(180_000);
    step(`invalid ${label} as ${renamed}`, {
      ...result,
      groupError: await groupError(),
      resultsHidden: await page.locator('[data-results]').isHidden(),
      downloadLinks: await page.getByRole('link', { name: /Download PDF/ }).count(),
      alertVisible: await page.getByRole('alert').filter({ hasText: /./ }).first().isVisible().catch(() => false),
    });
    if (result.kind === 'download') finding('Invalid input produced a downloadable PDF', { label, renamed });
    if (result.kind === 'timeout') finding('Invalid input never resolved', { label, renamed, result });
  }

  // ================= J. MOBILE SELECTED + CONVERT =================
  await page.setViewportSize({ width: 390, height: 844 });
  await choose('ledger.ods', ledger);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(900);
  await measure('app-mobile-selected');
  await page.locator('[data-run]').click();
  const mobileOutcome = await waitOutcome();
  step('mobile conversion outcome', mobileOutcome);
  if (mobileOutcome.kind === 'download') await measure('app-mobile-results-2');
  if (await page.getByRole('button', { name: 'Start over', exact: true }).count()) {
    await page.getByRole('button', { name: 'Start over', exact: true }).click();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ================= K. LANDING PAGE =================
  await page.goto(`${BASE}/pdf-tools/ods-to-pdf/`, { waitUntil: 'networkidle' });
  const faq = page.locator('main details').first();
  if (await faq.count()) {
    const faqBefore = await faq.evaluate((d) => d.open);
    await faq.locator('summary').first().click();
    const faqAfter = await faq.evaluate((d) => d.open);
    step('landing FAQ toggle', { faqBefore, faqAfter });
  } else {
    step('landing FAQ toggle', { missing: true });
  }
  await measure('landing-desktop-initial');
  await chooseViaButton('ledger.ods', ledger);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(900);
  step('landing Choose ODS', {
    url: page.url(),
    workspaceVisible: await workspaceVisible(),
    runLabel: await textOf('[data-run]'),
    uploadAgainVisible: await page.getByRole('button', { name: 'Upload again', exact: true }).isVisible(),
    appResetVisible: await page.locator('[data-app-reset]').isVisible(),
  });
  await measure('landing-desktop-selected');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await measure('landing-mobile-selected');
  await page.goto(`${BASE}/pdf-tools/ods-to-pdf/`, { waitUntil: 'networkidle' });
  await measure('landing-mobile-initial');

  // ================= SUMMARY =================
  const summary = {
    findings,
    appConsole: appConsole(),
    engineConsoleCount: log.console.length - appConsole().length,
    pageErrors: log.pageErrors,
    failedRequests: log.failedRequests,
    httpErrors: log.httpErrors,
    posts: log.posts,
  };
  step('log summary', summary);
  await writeFile(`${ROOT}report.json`, JSON.stringify({ steps, log, findings }, null, 2));
  console.log('\nDONE');
} catch (error) {
  console.log('\nERROR', String(error).slice(0, 3000));
  await page.screenshot({ path: `${ROOT}shots/error.png`, fullPage: true }).catch(() => {});
  await writeFile(`${ROOT}report.json`, JSON.stringify({ steps, log, findings, error: String(error) }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
