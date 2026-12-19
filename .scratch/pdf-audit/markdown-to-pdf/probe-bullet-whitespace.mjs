import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });

// ── whitespace-only re-probe with timeline ──
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(500);
console.log('empty error:', await page.locator('[data-wb-error]').textContent(), 'hidden:', await page.locator('[data-wb-error]').getAttribute('hidden'));
await page.locator('.wb-md-textarea').fill('   \n\n\t  \n');
for (const ms of [100, 300, 600, 1200, 2500]) {
  await page.waitForTimeout(ms === 100 ? 100 : ms - (ms === 300 ? 100 : ms === 600 ? 300 : ms === 1200 ? 600 : 1200));
  const s = await page.evaluate(() => ({
    errHidden: document.querySelector('[data-wb-error]')?.hidden,
    err: document.querySelector('[data-wb-error]')?.textContent,
    status: document.querySelector('[data-wb-status]')?.textContent,
    busy: document.querySelector('[data-wb-run]')?.disabled,
    meta: document.querySelector('[data-wb-meta]')?.textContent,
  }));
  console.log(ms, JSON.stringify(s));
}

// ── bullet glyph probe ──
await page.locator('.wb-md-textarea').fill('- apples\n- bananas\n\n1. first numbered');
await page.waitForTimeout(1500);
const state = await page.evaluate(() => ({
  meta: document.querySelector('[data-wb-meta]')?.textContent,
  actions: [...document.querySelectorAll('[data-wb-actions] > *')].map((e) => e.textContent),
}));
console.log('bullet state:', JSON.stringify(state));
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download$=".pdf"]').click()]);
const path = `${OUT}/downloads/bullet-probe.pdf`;
await download.saveAs(path);
const bytes = await readFile(path);
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const jdoc = await task.promise;
const content = await (await jdoc.getPage(1)).getTextContent();
console.log('bullet extracted items:', JSON.stringify(content.items.map((i) => ('str' in i ? i.str : ''))));
await task.destroy();
const lib = await PDFDocument.load(bytes);
console.log('pages:', lib.getPageCount());
// raw content stream: look for the bullet byte / WinAnsi 0x95
const raw = Buffer.from(bytes);
const streams = [];
for (const m of raw.toString('latin1').matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) streams.push(m[1]);
console.log('content stream snippet:', JSON.stringify(streams.join('\n').slice(0, 700)));
console.log('errors:', errors);
await page.screenshot({ path: `${OUT}/screens/bullet-probe.png`, fullPage: true });
await context.close();
await browser.close();
