// Audit probe for word-to-pdf: valid conversion, every invalid corpus input,
// every tool control, download re-verification, console/network capture,
// desktop (1440x1000) + mobile (390x844) layout overflow.
// Usage: node probe.mjs
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const CONVERT_TIMEOUT = 300_000;
await mkdir(`${ROOT}downloads`, { recursive: true });
await mkdir(`${ROOT}shots`, { recursive: true });

const report = { base: BASE, startedAt: new Date().toISOString(), steps: [], log: {} };

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [], posts: [] };
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.console.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => log.pageErrors.push(String(e)));
page.on('requestfailed', (r) => log.failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) log.httpErrors.push(`${r.status()} ${r.url()}`); });
page.on('request', (r) => { if (r.method() !== 'GET' || r.postDataBuffer()) log.posts.push(`${r.method()} ${r.url()}`); });

function step(name, detail) {
  report.steps.push({ name, detail });
  console.log(`\n## ${name}\n${typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2)}`);
}

async function textOf(selector) {
  return (await page.locator(selector).first().innerText().catch(() => '')).trim();
}
async function groupError() { return textOf('[data-group-error]'); }
async function summaryError() { return textOf('[data-error]'); }

async function choose(name, buffer, mimeType = DOCX_MIME) {
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer });
}
async function chooseViaButton(label, name, buffer, mimeType = DOCX_MIME) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label, exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function uploadAgain(name, buffer, mimeType = DOCX_MIME) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function dropFile(name, buffer, mimeType = DOCX_MIME) {
  const dt = await page.evaluateHandle(({ name, mimeType, bytes }) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], name, { type: mimeType }));
    return data;
  }, { name, mimeType, bytes: [...buffer] });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
}
async function clearSelection() {
  await page.locator('[data-clear]').first().click();
  await page.locator('[data-generic-workspace]').waitFor({ state: 'hidden' }).catch(() => {});
}
async function resetTool() {
  await page.locator('[data-app-reset]').first().click();
  await page.locator('[data-generic-workspace]').waitFor({ state: 'hidden' }).catch(() => {});
}

async function measure(label) {
  const data = await page.evaluate(() => {
    const visible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role=button]')]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 100);
        return { tag: el.tagName.toLowerCase(), text, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), disabled: el.disabled ?? undefined };
      });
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
    return { viewport: { w: window.innerWidth, h: window.innerHeight }, overflowX: document.documentElement.scrollWidth > window.innerWidth, docScrollWidth: document.documentElement.scrollWidth, interactive, clipped, overlaps, clippedText, hiddenOverflow };
  });
  await page.screenshot({ path: `${ROOT}shots/${label}.png`, fullPage: true });
  step(`layout ${label}`, {
    viewport: data.viewport, overflowX: data.overflowX, docScrollWidth: data.docScrollWidth,
    clipped: data.clipped, overlaps: data.overlaps, clippedText: data.clippedText, hiddenOverflow: data.hiddenOverflow,
    controls: data.interactive.map((c) => `${c.tag}[${c.text}]${c.disabled ? '(disabled)' : ''}`),
  });
  return data;
}

async function readPdf(path) {
  const bytes = await readFile(path);
  const doc = await PDFDocument.load(bytes);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  let done = false;
  const pages = [];
  try {
    const pdf = await task.promise;
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    done = true;
  } finally {
    if (done) await task.destroy();
  }
  return { size: bytes.length, header: bytes.subarray(0, 8).toString(), pdfLibPages: doc.getPageCount(), pdfjsPages: pages.length, pages };
}

async function waitForDownloadLink(filename, timeout = CONVERT_TIMEOUT) {
  const link = page.getByRole('link', { name: `Download PDF ${filename}`, exact: true });
  const started = Date.now();
  const samples = [];
  let last = '';
  while (Date.now() - started < timeout) {
    if (await link.isVisible().catch(() => false)) return { link, samples, seconds: Math.round((Date.now() - started) / 1000) };
    const status = await textOf('[data-status]');
    if (status && status !== last) { samples.push(`${Math.round((Date.now() - started) / 1000)}s: ${status.slice(0, 160)}`); last = status; }
    const err = await summaryError();
    if (err) throw new Error(`conversion error after ${Math.round((Date.now() - started) / 1000)}s: ${err}`);
    await page.waitForTimeout(3000);
  }
  throw new Error(`download link not visible after ${timeout}ms; samples=${samples.join(' | ')} status=${last}`);
}

async function downloadVia(link, target) {
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  await download.saveAs(`${ROOT}downloads/${target}`);
  return { suggested: download.suggestedFilename(), path: `${ROOT}downloads/${target}` };
}

async function runAndWaitError(label) {
  await page.locator('[data-run]').click();
  const started = Date.now();
  await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: CONVERT_TIMEOUT });
  return {
    label,
    seconds: Math.round((Date.now() - started) / 1000),
    summaryError: await summaryError(),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    downloadLinks: await page.getByRole('link', { name: /Download PDF/ }).count(),
  };
}

const meeting = await readFile(`${FIX}/meeting.docx`);

// =====================================================================
// APP DESKTOP
// =====================================================================
await page.goto(`${BASE}/app/word-to-pdf/`, { waitUntil: 'networkidle' });
step('goto app', {
  url: page.url(), title: await page.title(),
  robots: await page.locator('meta[name=robots]').getAttribute('content').catch(() => null),
  crossOriginIsolated: await page.evaluate(() => self.crossOriginIsolated),
});
await measure('app-desktop-initial');

// ---- pick-time refusals ----
const pickRefusals = [
  ['notes.txt', Buffer.from('plain text is not a word file'), 'text/plain'],
  ['simple-3p.pdf', await readFile(`${CORPUS}/simple-3p.pdf`), 'application/pdf'],
  ['corrupt.pdf', await readFile(`${CORPUS}/corrupt.pdf`), 'application/pdf'],
  ['zero-byte.pdf', await readFile(`${CORPUS}/zero-byte.pdf`), 'application/pdf'],
  ['not-a-pdf.pdf', await readFile(`${CORPUS}/not-a-pdf.pdf`), 'application/pdf'],
  ['protected.pdf', await readFile(`${CORPUS}/protected.pdf`), 'application/pdf'],
  ['rich.html', await readFile(`${CORPUS}/rich.html`), 'text/html'],
  ['tables.pdf', await readFile(`${CORPUS}/tables.pdf`), 'application/pdf'],
];
for (const [name, buffer, mime] of pickRefusals) {
  await choose(name, buffer, mime);
  step(`pick refusal ${name}`, {
    groupError: await groupError(),
    summaryError: await summaryError(),
    workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
    runDisabled: await page.locator('[data-run]').isDisabled(),
  });
}
await choose('big.docx', Buffer.alloc(11 * 1024 * 1024, 0));
step('pick refusal big.docx (11 MB)', { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible() });
await choose('zero-byte.docx', Buffer.alloc(0));
step('pick refusal zero-byte.docx', { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible() });
{
  const dt = await page.evaluateHandle(({ bytes }) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], 'meeting.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    data.items.add(new File([Uint8Array.from(bytes)], 'meeting-copy.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    return data;
  }, { bytes: [...meeting] });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
}
step('pick refusal two files at once (drop)', { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible() });

// ---- valid selection via Choose Word ----
await chooseViaButton('Choose Word', 'meeting.docx', meeting);
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(500);
step('selected meeting.docx via Choose Word', {
  selection: await textOf('[data-selection]'),
  workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
  runDisabled: await page.locator('[data-run]').isDisabled(),
  runLabel: await textOf('[data-run]'),
  previewMeta: await textOf('[data-generic-meta]'),
  clearInToolbar: await page.locator('.preview-toolbar [data-clear]').count(),
  uploadAgainVisible: await page.getByRole('button', { name: 'Upload again', exact: true }).isVisible(),
});
await measure('app-desktop-selected');

// Upload again control re-picks the same file
await uploadAgain('meeting.docx', meeting);
await page.waitForTimeout(400);
step('upload again meeting.docx', {
  selection: await textOf('[data-selection]'),
  resultsHidden: await page.locator('[data-results]').isHidden(),
  runDisabled: await page.locator('[data-run]').isDisabled(),
});

// ---- VALID CONVERSION ----
await page.locator('[data-run]').click();
const first = await waitForDownloadLink('meeting.pdf');
step('conversion finished (app desktop)', {
  seconds: first.seconds, statusSamples: first.samples,
  status: await textOf('[data-status]'),
  readyTitle: await textOf('[data-pdf-ready] .wb-stamp-title'),
  readyMeta: await textOf('[data-pdf-ready] [data-output-size]'),
  runVisible: await page.locator('[data-run]').isVisible(),
  error: await summaryError(),
});
await measure('app-desktop-results');

const linkInfo = await first.link.evaluate((a) => ({ text: a.textContent, aria: a.getAttribute('aria-label'), download: a.getAttribute('download'), title: a.title, href: a.getAttribute('href')?.slice(0, 20) }));
const dl1 = await downloadVia(first.link, 'app-desktop-meeting.pdf');
const pdf1 = await readPdf(dl1.path);
step('downloaded app-desktop-meeting.pdf', {
  linkInfo, suggestedFilename: dl1.suggested,
  size: pdf1.size, header: pdf1.header, pdfLibPages: pdf1.pdfLibPages, pdfjsPages: pdf1.pdfjsPages,
  pageTexts: pdf1.pages,
  hasTitle: pdf1.pages.join(' ').includes('Scribbleminds Meeting Notes'),
  hasSummary: pdf1.pages.join(' ').includes('summary line'),
  hasTable: pdf1.pages.join(' ').includes('Reyes, Amelia'),
});

// ---- RESULT CONTROLS ----
const chevron = page.getByRole('button', { name: 'Download options for meeting.pdf' });
await chevron.click();
step('download options menu open', {
  expanded: await chevron.getAttribute('aria-expanded'),
  items: await page.locator('[data-compress-download-menu] [role=menuitem]').allInnerTexts(),
});
await page.keyboard.press('Escape');
step('download options menu after Escape', {
  hidden: await page.locator('[data-compress-download-menu]').isHidden(),
  expanded: await chevron.getAttribute('aria-expanded'),
});
await chevron.click();
const [menuDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-download-menu] [role=menuitem]').filter({ hasText: 'Download PDF' }).click()]);
await menuDl.saveAs(`${ROOT}downloads/app-desktop-meeting-menu.pdf`);
step('download via options menu item', { filename: menuDl.suggestedFilename(), size: (await readFile(`${ROOT}downloads/app-desktop-meeting-menu.pdf`)).length });

const exportBtn = page.getByRole('button', { name: 'Export As', exact: true });
await exportBtn.click();
step('export menu open', { items: await page.locator('[data-compress-export-menu] [role=menuitem]').allInnerTexts() });
const [jpgDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-export-menu] [role=menuitem]').filter({ hasText: 'Image (.jpg)' }).click()]);
await jpgDl.saveAs(`${ROOT}downloads/app-desktop-meeting-export.jpg`);
const jpgBytes = await readFile(`${ROOT}downloads/app-desktop-meeting-export.jpg`);
step('export jpg', { filename: jpgDl.suggestedFilename(), magic: jpgBytes.subarray(0, 3).toString('hex'), size: jpgBytes.length, status: await textOf('[data-status]') });
await exportBtn.click();
const [pngDl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-export-menu] [role=menuitem]').filter({ hasText: 'Image (.png)' }).click()]);
await pngDl.saveAs(`${ROOT}downloads/app-desktop-meeting-export.png`);
const pngBytes = await readFile(`${ROOT}downloads/app-desktop-meeting-export.png`);
step('export png', { filename: pngDl.suggestedFilename(), magic: pngBytes.subarray(0, 8).toString('hex'), size: pngBytes.length, status: await textOf('[data-status]') });

const toggle = page.locator('.compress-continue-toggle');
const tilesBefore = await page.locator('.compress-continue-list li').count();
await toggle.click();
const tilesAfter = await page.locator('.compress-continue-list li').count();
const showLabel = await textOf('.compress-continue-toggle');
await toggle.click();
const tilesCollapsed = await page.locator('.compress-continue-list li').count();
step('show more/less', { tilesBefore, tilesAfter, showLabel, tilesCollapsed });

const continueLinks = page.locator('.compress-continue-list a');
const continueCount = await continueLinks.count();
const continueHrefs = [];
for (let i = 0; i < Math.min(continueCount, 3); i += 1) continueHrefs.push(await continueLinks.nth(i).getAttribute('href'));
const continuePage = await context.newPage();
const continueResponse = await continuePage.goto(BASE + continueHrefs[0], { waitUntil: 'domcontentloaded' });
step('continue in link target', { count: continueCount, hrefs: continueHrefs, status: continueResponse?.status(), title: await continuePage.title() });
await continuePage.close();

await page.getByRole('button', { name: 'Print result meeting.pdf' }).click();
const printStarted = Date.now();
while (Date.now() - printStarted < 45_000) {
  const status = await textOf('[data-status]');
  const err = await summaryError();
  if (err || status.includes('Print dialog requested') || status.includes('could not be printed')) break;
  await page.waitForTimeout(1000);
}
step('print button', {
  seconds: Math.round((Date.now() - printStarted) / 1000),
  status: await textOf('[data-status]'),
  error: await summaryError(),
  printRootPresent: await page.locator('[data-pdf-print-root]').count(),
});
await page.evaluate(() => document.querySelector('[data-pdf-print-root]')?.remove());

// ---- START OVER / SECOND CONVERSION (engine reuse) ----
await page.getByRole('button', { name: 'Start over', exact: true }).click();
step('after start over', {
  status: await textOf('[data-status]'),
  resultsHidden: await page.locator('[data-results]').isHidden(),
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
  chooseVisible: await page.getByRole('button', { name: 'Choose Word', exact: true }).isVisible(),
});
await choose('meeting.docx', meeting);
await page.locator('[data-run]').click();
const second = await waitForDownloadLink('meeting.pdf');
step('second conversion after start over (engine reuse)', { seconds: second.seconds, samples: second.samples });
await page.getByRole('button', { name: 'Delete result' }).click();
step('after Delete result', {
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
  resultsHidden: await page.locator('[data-results]').isHidden(),
  dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
});

// ---- ENGINE-INVALID ZIP NAMED .docx (engine warm) ----
await choose('mixed.docx', await readFile(`${FIX}/mixed.zip`));
step('mixed.docx selected', { workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(), groupError: await groupError() });
step('mixed.docx converted', await runAndWaitError('mixed.docx'));
await clearSelection();

// ---- MAGIC-CHECK REFUSALS RENAMED .docx ----
const renamed = [
  ['simple-3p.docx', `${CORPUS}/simple-3p.pdf`],
  ['corrupt.docx', `${CORPUS}/corrupt.pdf`],
  ['not-a-pdf.docx', `${CORPUS}/not-a-pdf.pdf`],
  ['protected.docx', `${CORPUS}/protected.pdf`],
  ['rich.docx', `${CORPUS}/rich.html`],
  ['tables.docx', `${CORPUS}/tables.pdf`],
];
for (const [name, path] of renamed) {
  await choose(name, await readFile(path));
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  step(`${name} converted`, await runAndWaitError(name));
  await clearSelection();
}
await choose('zero-byte.docx', Buffer.alloc(0));
step('zero-byte.docx renamed', { groupError: await groupError(), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible() });

// ---- DROP ZONE / CLEAR / RESET ----
await dropFile('meeting.docx', meeting);
await page.waitForTimeout(400);
step('dropped meeting.docx', {
  workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
  runDisabled: await page.locator('[data-run]').isDisabled(),
  previewMeta: await textOf('[data-generic-meta]'),
});
await clearSelection();
step('after Clear selection', {
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
  dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
});
await dropFile('meeting.docx', meeting);
await page.waitForTimeout(400);
await resetTool();
step('after Reset tool', {
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
  dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
  chooseVisible: await page.getByRole('button', { name: 'Choose Word', exact: true }).isVisible(),
});

// =====================================================================
// APP MOBILE (same page -> warm engine)
// =====================================================================
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await measure('app-mobile-initial');
await choose('meeting.docx', meeting);
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(500);
await measure('app-mobile-selected');
await page.locator('[data-run]').click();
const third = await waitForDownloadLink('meeting.pdf');
step('conversion finished (app mobile)', { seconds: third.seconds, samples: third.samples, status: await textOf('[data-status]'), error: await summaryError() });
await measure('app-mobile-results');
const dl3 = await downloadVia(third.link, 'app-mobile-meeting.pdf');
const pdf3 = await readPdf(dl3.path);
step('downloaded app-mobile-meeting.pdf', { suggestedFilename: dl3.suggested, size: pdf3.size, pages: pdf3.pdfjsPages, text: pdf3.pages.join(' ').slice(0, 400) });
await page.getByRole('button', { name: 'Start over', exact: true }).click();

// =====================================================================
// LANDING DESKTOP
// =====================================================================
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(`${BASE}/pdf-tools/word-to-pdf/`, { waitUntil: 'networkidle' });
step('goto landing', { url: page.url(), title: await page.title(), robots: await page.locator('meta[name=robots]').getAttribute('content').catch(() => null) });
await measure('landing-desktop');
const faq = page.locator('main details').first();
const faqBefore = await faq.evaluate((d) => d.open);
await faq.locator('summary').first().click();
const faqAfter = await faq.evaluate((d) => d.open);
step('landing FAQ toggle', { faqBefore, faqAfter });

await chooseViaButton('Choose Word', 'meeting.docx', meeting);
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(500);
step('landing Choose Word', {
  url: page.url(),
  workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
  runLabel: await textOf('[data-run]'),
  uploadAgainVisible: await page.getByRole('button', { name: 'Upload again', exact: true }).isVisible(),
  appResetVisible: await page.locator('[data-app-reset]').first().isVisible(),
});
await measure('landing-desktop-selected');
await page.locator('[data-run]').click();
const fourth = await waitForDownloadLink('meeting.pdf');
step('conversion finished (landing desktop)', { seconds: fourth.seconds, samples: fourth.samples, status: await textOf('[data-status]'), error: await summaryError() });
await measure('landing-desktop-results');
const dl4 = await downloadVia(fourth.link, 'landing-desktop-meeting.pdf');
const pdf4 = await readPdf(dl4.path);
step('downloaded landing-desktop-meeting.pdf', {
  suggestedFilename: dl4.suggested, size: pdf4.size, pdfLibPages: pdf4.pdfLibPages, pdfjsPages: pdf4.pdfjsPages,
  pageTexts: pdf4.pages,
  hasTitle: pdf4.pages.join(' ').includes('Scribbleminds Meeting Notes'),
});
await page.getByRole('button', { name: 'Start over', exact: true }).click();
await choose('meeting.docx', meeting);
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.locator('[data-app-reset]').first().click();
step('landing Reset tool', { workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(), chooseVisible: await page.getByRole('button', { name: 'Choose Word', exact: true }).isVisible() });

// =====================================================================
// LANDING MOBILE
// =====================================================================
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.goto(`${BASE}/pdf-tools/word-to-pdf/`, { waitUntil: 'networkidle' });
await measure('landing-mobile');
await choose('meeting.docx', meeting);
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(500);
await measure('landing-mobile-selected');

report.log = log;
report.finishedAt = new Date().toISOString();
await writeFile(`${ROOT}report.json`, JSON.stringify(report, null, 2));
console.log('\nSaved report.json');
await browser.close();
