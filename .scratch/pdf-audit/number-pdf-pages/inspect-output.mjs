// Inspect a downloaded numbered PDF: page count, per-page text items with positions.
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const file = process.argv[2];
const bytes = await readFile(file);
const doc = await PDFDocument.load(bytes, { updateMetadata: false });
console.log('pdf-lib pages:', doc.getPageCount());
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const pdf = await task.promise;
console.log('pdfjs pages:', pdf.numPages);
for (let i = 1; i <= pdf.numPages; i += 1) {
  const page = await pdf.getPage(i);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = content.items.filter((it) => 'str' in it && it.str.trim()).map((it) => ({
    str: it.str, x: +it.transform[4].toFixed(2), y: +it.transform[5].toFixed(2),
    a: +it.transform[0].toFixed(3), b: +it.transform[1].toFixed(3), c: +it.transform[2].toFixed(3), d: +it.transform[3].toFixed(3),
    w: +it.width.toFixed(2), h: +it.height.toFixed(2),
  }));
  const rotated = page.rotate;
  const vpItems = items.map((it) => {
    const m = [it.a, it.b, it.c, it.d, it.x, it.y];
    const [a, b, c, d, e, f] = vp.transform;
    const x = a * m[4] + c * m[5] + e;
    const y = b * m[4] + d * m[5] + f;
    return { ...it, vx: +x.toFixed(2), vy: +y.toFixed(2) };
  });
  console.log(`page ${i} rotate=${rotated} size=${vp.width}x${vp.height}`, JSON.stringify(vpItems));
}
await task.destroy();
