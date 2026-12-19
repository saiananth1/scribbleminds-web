// Inspect the output of interleaving an encrypted PDF with a valid one.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(HERE, '../../pdf-edge-corpus/files');
const BASE = 'http://127.0.0.1:4361';
const fx = (n) => path.join(CORPUS, n);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text()); });
await page.goto(`${BASE}/app/pdf-interleave/`, { waitUntil: 'domcontentloaded' });
await page.locator('#wb-pdf-interleave-file').waitFor({ state: 'attached' });
await page.locator('#wb-pdf-interleave-file').setInputFiles([fx('simple-3p.pdf'), fx('protected.pdf')]);
await page.locator('[data-wb-run]').click();
await page.locator('[data-wb-actions] a[download]').waitFor({ state: 'visible', timeout: 60000 });
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download]').click()]);
const bytes = await readFile(await dl.path());
await writeFile(path.join(HERE, 'downloads/simple3p-protected-interleaved.pdf'), bytes);

const doc = await PDFDocument.load(bytes);
console.log('pdf-lib page count:', doc.getPageCount(), 'sizes:', doc.getPages().map((p) => `${p.getWidth()}x${p.getHeight()}`).join(', '));

const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
try {
  const pdf = await task.promise;
  console.log('pdfjs page count:', pdf.numPages);
  for (let i = 1; i <= pdf.numPages; i++) {
    try {
      const p = await pdf.getPage(i);
      const tc = await p.getTextContent();
      const text = tc.items.filter((it) => 'str' in it).map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      let render = 'ok';
      try {
        const vp = p.getViewport({ scale: 0.5 });
        const canvas = { width: Math.ceil(vp.width), height: Math.ceil(vp.height), getContext: () => null };
        await p.render({ canvasContext: null, viewport: vp, canvas }).promise;
        render = 'rendered';
      } catch (e) {
        render = `render error: ${e.message}`;
      }
      console.log(`page ${i}: text=${JSON.stringify(text)} ${render}`);
    } catch (e) {
      console.log(`page ${i}: ERROR ${e.message}`);
    }
  }
  await task.destroy();
} catch (e) {
  console.log('pdfjs open failed:', e.message);
}

// What does the source look like under the same flags?
const srcTask = getDocument({ data: new Uint8Array(await readFile(fx('protected.pdf'))), useSystemFonts: true });
try {
  const src = await srcTask.promise;
  console.log('protected.pdf opens in pdfjs without password?! pages:', src.numPages);
  await srcTask.destroy();
} catch (e) {
  console.log('protected.pdf pdfjs open error:', e.name, e.message);
}
await browser.close();
