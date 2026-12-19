// Invalid inputs, picker refusals and remaining workspace controls on the app route.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const OUT = new URL('./', import.meta.url).pathname;
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const INVALID_MSG = 'This file could not be converted. Choose a valid, unlocked .pptx file.';

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [], pageErrors = [], failedRequests = [], posts = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
page.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });

async function fresh() {
  await page.goto(BASE + '/app/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
}
async function choose(name, mimeType, buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}
async function bodyText() { return (await page.locator('body').innerText()).replace(/\s+/g, ' '); }

const results = [];

// 1) Picker refusals.
await fresh();
await choose('notes.txt', 'text/plain', Buffer.from('plain text is not a deck'));
await page.waitForTimeout(400);
let text = await bodyText();
results.push({ case: 'wrong type notes.txt', expected: 'is not a supported file type', ok: /is not a supported file type/.test(text), text: text.slice(0, 300) });

await choose('big.pptx', MIME, Buffer.alloc(11 * 1024 * 1024, 0));
await page.waitForTimeout(400);
text = await bodyText();
results.push({ case: 'oversize 11MB', expected: /exceeds/i, ok: /exceeds/i.test(text), text: text.slice(0, 300) });

// 2) Invalid corpus contents, renamed as .pptx so they reach the converter.
for (const file of ['simple-3p.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf', 'rich.html']) {
  await fresh();
  await choose(file.replace(/\.[^.]+$/, '') + '.pptx', MIME, await readFile(`${CORPUS}/${file}`));
  const opened = await page.locator('[data-generic-workspace]').waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  if (!opened) {
    // Rejected at the picker (e.g. zero-byte): record the inline message instead.
    const pickerText = (await bodyText()).slice(0, 400);
    results.push({ case: `invalid ${file}`, outcome: 'picker-rejected', pickerText, ok: /empty|contains data/i.test(pickerText) });
    continue;
  }
  await page.getByRole('button', { name: 'Convert PowerPoint to PDF', exact: true }).click();
  const outcome = await Promise.race([
    page.locator('[data-error]').waitFor({ state: 'visible', timeout: 90000 }).then(() => 'error'),
    page.getByRole('link', { name: /Download PDF/ }).waitFor({ state: 'visible', timeout: 90000 }).then(() => 'download'),
  ]).catch(() => 'timeout');
  const errorText = outcome === 'error' ? (await page.locator('[data-error]').innerText()).replace(/\s+/g, ' ').trim() : '';
  const downloadVisible = await page.getByRole('link', { name: /Download PDF/ }).isVisible().catch(() => false);
  results.push({ case: `invalid ${file}`, outcome, errorText, downloadVisible, ok: outcome === 'error' && errorText.includes(INVALID_MSG) && !downloadVisible });
  if (file === 'rich.html') await page.screenshot({ path: `${OUT}shots/app-desktop-invalid-rich-html.png`, fullPage: true });
}

// 3) Upload again control: after choosing a deck, Upload again should let us replace the file.
await fresh();
await choose('deck.pptx', MIME, await readFile(`${FIX}/deck.pptx`));
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
const pickerAgain = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
await page.getByRole('button', { name: 'Upload again' }).click();
const chooser = await pickerAgain;
let afterUploadAgain;
if (chooser) {
  await chooser.setFiles({ name: 'deck2.pptx', mimeType: MIME, buffer: await readFile(`${FIX}/deck.pptx`) });
  await page.waitForTimeout(500);
  afterUploadAgain = 'opened picker; replaced -> ' + ((await bodyText()).includes('deck2.pptx') ? 'deck2 shown' : 'deck2 NOT shown');
} else {
  afterUploadAgain = 'no picker; text: ' + (await bodyText()).slice(0, 200);
}
results.push({ case: 'Upload again control', afterUploadAgain });

// 4) Keyboard: choose via file input keyboard? Check the file input is reachable.
const inputInfo = await page.evaluate(() => {
  const input = document.querySelector('input[type=file]');
  return input ? { accept: input.accept, multiple: input.multiple, hidden: getComputedStyle(input).display === 'none' || input.hidden } : null;
});
results.push({ case: 'file input attributes', inputInfo });

await writeFile(`${OUT}invalid-report.json`, JSON.stringify({ results, consoleErrors, pageErrors, failedRequests, posts }, null, 2));
for (const r of results) console.log(JSON.stringify(r));
console.log('posts:', JSON.stringify(posts));
console.log('consoleErrors:', JSON.stringify(consoleErrors));
console.log('pageErrors:', JSON.stringify(pageErrors));
console.log('failedRequests:', JSON.stringify(failedRequests));
await context.close();
await browser.close();
