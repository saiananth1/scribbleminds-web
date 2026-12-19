// Multi-slide conversion + unicode/long filename check for odp-to-pdf.
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
await mkdir(`${ROOT}downloads`, { recursive: true });
const ODP_MIME = 'application/vnd.oasis.opendocument.presentation';
const slides3 = await readFile(`${ROOT}fixtures/slides-3.odp`);

async function readPdfBytes(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  const out = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const content = await (await pdf.getPage(i)).getTextContent();
    out.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
  }
  await task.destroy();
  return out;
}

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/app/odp-to-pdf/`, { waitUntil: 'networkidle' });

async function convert(name, buffer) {
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType: ODP_MIME, buffer });
  await page.locator('[data-run]').click();
  const link = page.getByRole('link', { name: `Download PDF ${name.replace(/\.odp$/i, '.pdf')}`, exact: true });
  await link.waitFor({ timeout: 300_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const path = `${ROOT}downloads/${download.suggestedFilename().replace(/[^\w.-]+/g, '_')}`;
  await download.saveAs(path);
  const bytes = await readFile(path);
  const doc = await PDFDocument.load(bytes);
  const pages = await readPdfBytes(bytes);
  return { suggested: download.suggestedFilename(), size: bytes.length, pageCount: doc.getPageCount(), pages };
}

const three = await convert('slides-3.odp', slides3);
console.log('3-slide conversion:', JSON.stringify(three, null, 2));

const longName = `prés-植物-über-${'very-long-name-'.repeat(8)}end.odp`;
const long = await convert(longName, slides3);
console.log('long unicode filename conversion:', JSON.stringify({ suggested: long.suggested, pageCount: long.pageCount, first: long.pages[0] }, null, 2));
console.log('console errors (engine internals expected):', errors.length);
await browser.close();
