import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/txt-to-pdf';
const DOWNLOADS = path.join(OUT, 'downloads');
await mkdir(DOWNLOADS, { recursive: true });
const results = [];

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const numPages = doc.numPages;
  const pages = [];
  for (let i = 1; i <= numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
  }
  await task.destroy();
  return { numPages, text: pages.join('\n') };
}

const squash = (value) => value.replace(/\s+/g, '');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = { console: [], pageerror: [], failed: [] };
page.on('console', (msg) => { if (msg.type() === 'error') log.console.push(msg.text()); });
page.on('pageerror', (err) => log.pageerror.push(err.message));
page.on('requestfailed', (req) => log.failed.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}

async function choose(name, content, mime = 'text/plain') {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: mime, buffer: Buffer.from(content) });
}

async function outcome() {
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-error]')?.textContent?.trim();
    const groupErr = document.querySelector('[data-group-error]')?.textContent?.trim();
    const link = document.querySelector('[data-results] a[download]');
    return Boolean(err || groupErr || link);
  }, null, { timeout: 120_000 });
  const error = (await page.locator('[data-error]').first().textContent())?.trim() ?? '';
  const groupError = (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '';
  return { error, groupError, links: await page.locator('[data-results] a[download]').count() };
}

async function download(saveAs) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  await writeFile(path.join(DOWNLOADS, saveAs), bytes);
  return { suggested: dl.suggestedFilename(), bytes };
}

async function scenario(id, name, content, { mime, saveAs = `${id}.pdf` } = {}) {
  await goto();
  await choose(name, content, mime);
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  const { error, groupError, links } = await outcome();
  const entry = { id, error, groupError, links };
  if (links && !error) {
    const { suggested, bytes } = await download(saveAs);
    const pdf = await readPdf(bytes);
    entry.suggested = suggested;
    entry.numPages = pdf.numPages;
    entry.intact = squash(pdf.text) === squash(String(content).replace(/\r\n?/g, '\n').replace(/^\uFEFF/, ''));
    entry.extracted = pdf.text.slice(0, 400);
    if (!entry.intact) entry.source = String(content).slice(0, 400);
  }
  results.push(entry);
  console.log(JSON.stringify(entry));
}

await goto();

// Unicode coverage, script by script (the shared fallback fonts decide what is accepted).
const scripts = {
  latin: 'café ñ ü € £ “quotes” – dash … ellipsis',
  cyrillic: 'Привет Москва',
  thai: 'สวัสดี ฿300',
  arabic: 'مرحبا بالعالم',
  bengali: 'বাংলা',
  khmer: 'ខ្មែរ',
  sinhala: 'සිංහල',
  thaana: 'ދިވެހި',
  vietnamese: 'Bình Định',
  hebrew: 'שלום',
  greek: 'Αθήνα',
  devanagari: 'नमस्ते',
  cjk: '日本語',
  emoji: '😀🚀',
};
for (const [script, text] of Object.entries(scripts)) {
  await scenario(`script-${script}`, `${script}.txt`, `${text}\n`);
}

await scenario('mixed-supported', 'mixed.txt', [
  'Latin: café € £ “quotes” – …',
  'Cyrillic: Привет Москва',
  'Thai: สวัสดี ฿300',
  'Vietnamese: Bình Định',
].join('\n') + '\n');

// Long unbroken word.
await scenario('unbroken-5000', 'unbroken.txt', 'x'.repeat(5000));

// Leading/trailing spaces and blank lines.
await scenario('spaces-blanks', 'spaces.txt', '   leading\n\n\ntrailing   \n\n');

// Tab-only line (whitespace only overall).
await scenario('tab-only', 'tab-only.txt', '\t\t\n');

// Page-cap boundary with a trailing newline.
await scenario('2400-plus-newline', 'cap.txt', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n') + '\n');

// Filename mapping.
await scenario('filename-dots', 'archive.tar.txt', 'dots\n');
await scenario('filename-unicode', '日本語のファイル.txt', 'unicode filename\n');

// Long filename at mobile width: selection + result overflow check.
await page.setViewportSize({ width: 390, height: 844 });
await goto();
const longName = 'l'.repeat(110) + '.txt';
await choose(longName, 'long filename\n');
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
const longOutcome = await outcome();
const longDownload = longOutcome.links ? await download('long-name.pdf') : null;
const overflowAfterLongName = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
results.push({ id: 'long-filename-mobile', suggested: longDownload?.suggested, overflowAfterLongName });
console.log(JSON.stringify(results.at(-1)));

// Selection error then recovery.
await page.setViewportSize({ width: 1440, height: 1000 });
await goto();
await choose('bad.pdf', 'not a pdf', 'application/pdf');
const badMessage = (await page.locator('[data-group-error]').first().textContent())?.trim();
await choose('good.txt', 'recovered\n');
const recoveryMessage = (await page.locator('[data-group-error]').first().textContent())?.trim();
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
const recovery = await outcome();
results.push({ id: 'error-recovery', badMessage, recoveryMessage, recovery });
console.log(JSON.stringify(results.at(-1)));

// Invalid second file after a valid selection: does the old file stay selected?
await goto();
await choose('keep.txt', 'kept content\n');
await choose('bad.pdf', 'nope', 'application/pdf');
const staleMessage = (await page.locator('[data-group-error]').first().textContent())?.trim();
const staleRows = await page.locator('[data-files] li').allTextContents();
const staleLinkBefore = await page.locator('[data-results] a[download]').count();
results.push({ id: 'stale-selection', staleMessage, staleRows, staleLinkBefore });
console.log(JSON.stringify(results.at(-1)));

// Reconvert when results are current.
await goto();
await choose('again.txt', 'again\n');
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
await outcome();
await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
const currentStatus = (await page.locator('[data-status]').first().textContent())?.trim();
results.push({ id: 'reconvert-status', currentStatus });
console.log(JSON.stringify(results.at(-1)));

// Console/network hygiene across this whole run.
results.push({ id: 'log', ...log });
console.log(JSON.stringify(results.at(-1)));

await browser.close();
await writeFile(path.join(OUT, 'deep-report.json'), JSON.stringify(results, null, 2));
