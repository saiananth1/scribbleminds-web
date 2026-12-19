import { chromium } from '@playwright/test';
import { createCanvas } from '@napi-rs/canvas';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/txt-to-pdf';
const FIX = `${OUT}/fixtures`;
const SHOTS = `${OUT}/screenshots`;
await mkdir(FIX, { recursive: true });
await mkdir(SHOTS, { recursive: true });

const lines = Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`);
await writeFile(`${FIX}/cap-2400.txt`, lines.join('\n'));
await writeFile(`${FIX}/cap-2400-trailing-newline.txt`, lines.join('\n') + '\n');
await writeFile(`${FIX}/khmer.txt`, 'ខ្មែរ\n');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function chooseFile(filePath, name) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'text/plain', buffer: await readFile(filePath) });
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 180_000 });
  return {
    error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    links: await page.locator('[data-results] a[download]').count(),
  };
}

// Control: no trailing newline converts to 50 pages.
await goto();
await chooseFile(`${FIX}/cap-2400.txt`, 'cap-2400.txt');
const noNewline = await convert();
let controlPages = null;
if (noNewline.links) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  await writeFile(`${OUT}/downloads/cap-2400.pdf`, bytes);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  controlPages = doc.numPages;
  await task.destroy();
}
console.log('cap-2400.txt (no trailing newline):', JSON.stringify({ ...noNewline, pages: controlPages }));

// Case: identical content plus the conventional final newline.
await goto();
await chooseFile(`${FIX}/cap-2400-trailing-newline.txt`, 'cap-2400-trailing-newline.txt');
const withNewline = await convert();
console.log('cap-2400-trailing-newline.txt:', JSON.stringify(withNewline));
await page.screenshot({ path: `${SHOTS}/cap-trailing-newline.png`, fullPage: true });

// Khmer render evidence.
await goto();
await chooseFile(`${FIX}/khmer.txt`, 'khmer.txt');
const khmer = await convert();
console.log('khmer.txt:', JSON.stringify(khmer));
if (khmer.links) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-results] a[download]').first().click()]);
  const bytes = await readFile(await dl.path());
  await writeFile(`${OUT}/downloads/khmer.pdf`, bytes);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const pdfPage = await doc.getPage(1);
  const viewport = pdfPage.getViewport({ scale: 6 });
  const canvas = createCanvas(viewport.width, viewport.height);
  const canvasContext = canvas.getContext('2d');
  await pdfPage.render({ canvasContext, viewport, canvas }).promise;
  await writeFile(`${SHOTS}/khmer-render.png`, canvas.toBuffer('image/png'));
  const content = await pdfPage.getTextContent();
  console.log('khmer extracted:', JSON.stringify(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ')));
  await task.destroy();
}

console.log('log:', log);
await browser.close();
