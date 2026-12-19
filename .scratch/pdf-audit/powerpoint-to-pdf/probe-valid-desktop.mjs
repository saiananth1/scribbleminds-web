// Valid conversion on the landing route (desktop) + workspace controls + PDF verification.
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
await mkdir(`${OUT}downloads`, { recursive: true });
await mkdir(`${OUT}shots`, { recursive: true });

async function readPdf(path) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  const pdf = await task.promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    pages.push(content.items.flatMap((it) => ('str' in it && it.str.trim() ? [it.str] : [])).join(' '));
  }
  await task.destroy();
  return pages;
}

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [], pageErrors = [], failedRequests = [], apiRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api/')) apiRequests.push(`${r.method()} ${r.url()}`); });

await page.goto(BASE + '/pdf-tools/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
await (await picker).setFiles({ name: 'deck.pptx', mimeType: MIME, buffer: await readFile(`${FIX}/deck.pptx`) });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });

const pct = async () => (await page.locator('body').innerText()).match(/(\d+)%/)?.[1];
console.log('zoom initial:', await pct());
await page.getByRole('button', { name: 'Zoom out' }).click();
console.log('after zoom out:', await pct());
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.getByRole('button', { name: 'Zoom in' }).click();
console.log('after zoom in x2:', await pct());
await page.getByRole('button', { name: 'Fit to width' }).click();
console.log('after fit:', await pct());
await page.getByRole('button', { name: 'Zoom in' }).click();
console.log('after zoom in from fit:', await pct());
await page.screenshot({ path: `${OUT}shots/landing-desktop-workspace.png`, fullPage: true });

const started = Date.now();
await page.getByRole('button', { name: 'Convert PowerPoint to PDF', exact: true }).click();
const outcome = await Promise.race([
  page.getByRole('link', { name: /Download PDF/ }).waitFor({ state: 'visible', timeout: 420000 }).then(() => 'download'),
  page.locator('[data-error]').waitFor({ state: 'visible', timeout: 420000 }).then(() => 'error'),
]).catch(() => 'timeout');
console.log('conversion outcome:', outcome, 'in', Math.round((Date.now() - started) / 1000) + 's');
if (outcome === 'error') console.log('error text:', await page.locator('[data-error]').innerText());
const downloadLink = page.getByRole('link', { name: /Download PDF/ });
console.log('download link text:', outcome === 'download' ? await downloadLink.innerText() : '(none)');
await page.screenshot({ path: `${OUT}shots/landing-desktop-converted.png`, fullPage: true });

if (outcome === 'download') {
  const downloading = page.waitForEvent('download', { timeout: 60000 });
  await downloadLink.click();
  const download = await downloading;
  const savePath = `${OUT}downloads/landing-deck.pdf`;
  await download.saveAs(savePath);
  console.log('suggested filename:', download.suggestedFilename());
  const pages = await readPdf(savePath);
  console.log('PDF pages:', pages.length);
  pages.forEach((t, i) => console.log(`page ${i + 1}:`, t));
  const expect = [['Scribbleminds Launch Deck', 'First bullet', 'Second bullet'], ['Roadmap', 'Reyes', 'Amelia']];
  const ok = pages.length === 2 && expect.every((terms, i) => terms.every((term) => pages[i]?.includes(term)));
  console.log('VERIFY page count + slide text:', ok ? 'PASS' : 'FAIL');
}

// Reset tool control
await page.getByRole('button', { name: 'Reset tool' }).click();
await page.waitForTimeout(500);
console.log('after reset, Choose visible:', await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).isVisible());
console.log('after reset, workspace visible:', await page.locator('[data-generic-workspace]').isVisible().catch(() => false));
await page.screenshot({ path: `${OUT}shots/landing-desktop-reset.png`, fullPage: true });

console.log('api requests:', JSON.stringify(apiRequests));
console.log('consoleErrors:', JSON.stringify(consoleErrors));
console.log('pageErrors:', JSON.stringify(pageErrors));
console.log('failedRequests:', JSON.stringify(failedRequests));
await writeFile(`${OUT}valid-desktop-report.json`, JSON.stringify({ outcome, consoleErrors, pageErrors, failedRequests, apiRequests }, null, 2));
await context.close();
await browser.close();
