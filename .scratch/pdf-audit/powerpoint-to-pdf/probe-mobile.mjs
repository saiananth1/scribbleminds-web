// Mobile (390x844) valid conversion on the app route + workspace layout checks.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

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
const overflow = (page) => page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth > window.innerWidth, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await context.newPage();
const consoleErrors = [], pageErrors = [], failedRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));

await page.goto(BASE + '/app/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
const picker = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
await (await picker).setFiles({ name: 'deck.pptx', mimeType: MIME, buffer: await readFile(`${FIX}/deck.pptx`) });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
console.log('workspace overflow:', JSON.stringify(await overflow(page)));
await page.screenshot({ path: `${OUT}shots/app-mobile-workspace.png`, fullPage: true });

const started = Date.now();
await page.getByRole('button', { name: 'Convert PowerPoint to PDF', exact: true }).click();
const outcome = await Promise.race([
  page.getByRole('link', { name: /Download PDF/ }).waitFor({ state: 'visible', timeout: 420000 }).then(() => 'download'),
  page.locator('[data-error]').waitFor({ state: 'visible', timeout: 420000 }).then(() => 'error'),
]).catch(() => 'timeout');
console.log('conversion outcome:', outcome, 'in', Math.round((Date.now() - started) / 1000) + 's');
if (outcome === 'error') console.log('error text:', await page.locator('[data-error]').innerText());
console.log('converted overflow:', JSON.stringify(await overflow(page)));
await page.screenshot({ path: `${OUT}shots/app-mobile-converted.png`, fullPage: true });

if (outcome === 'download') {
  const downloading = page.waitForEvent('download', { timeout: 60000 });
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const download = await downloading;
  const savePath = `${OUT}downloads/mobile-deck.pdf`;
  await download.saveAs(savePath);
  console.log('suggested filename:', download.suggestedFilename());
  const pages = await readPdf(savePath);
  console.log('PDF pages:', pages.length);
  pages.forEach((t, i) => console.log(`page ${i + 1}:`, t));
  const expect = [['Scribbleminds Launch Deck', 'First bullet', 'Second bullet'], ['Roadmap', 'Reyes', 'Amelia']];
  console.log('VERIFY page count + slide text:', pages.length === 2 && expect.every((terms, i) => terms.every((t) => pages[i]?.includes(t))) ? 'PASS' : 'FAIL');
}

// Zoom controls on mobile viewport
for (const name of ['Zoom out', 'Zoom in', 'Fit to width']) {
  const btn = page.getByRole('button', { name });
  console.log(`control ${name}: visible=${await btn.isVisible().catch(() => false)} enabled=${await btn.isEnabled().catch(() => false)}`);
}

console.log('consoleErrors:', JSON.stringify(consoleErrors));
console.log('pageErrors:', JSON.stringify(pageErrors));
console.log('failedRequests:', JSON.stringify(failedRequests));
await context.close();
await browser.close();
