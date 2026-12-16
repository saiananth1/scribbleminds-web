import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import sharp from 'sharp';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const outDir = path.join(root, 'public/examples/pdf-viewer');
const scratchDir = path.join(root, '.scratch/pdf-viewer-probe');
await mkdir(outDir, { recursive: true });
await mkdir(scratchDir, { recursive: true });

// Synthetic 3-page review document, 300x400 pt per page.
// Page 1 red/slate heading, page 2 green table-ish lines, page 3 blue footer block.
const pdf = await PDFDocument.create();
pdf.setTitle('Three-page review sample');
const font = await pdf.embedFont(StandardFonts.Helvetica);
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
const pagesSpec = [
  { heading: 'Page 1 - Cover', body: ['Review sample for PDF Viewer.', 'Total-cash line: 1,240', 'Status: received'], color: rgb(0.85, 0.2, 0.2), rect: [30, 300, 240, 54] },
  { heading: 'Page 2 - Invoice lines', body: ['Item A .... 300', 'Item B .... 940', 'Total ...... 1,240'], color: rgb(0.12, 0.55, 0.3), rect: [30, 300, 240, 54] },
  { heading: 'Page 3 - Notes', body: ['Check the smallest line,', 'then print the whole file.', 'End of sample.'], color: rgb(0.15, 0.3, 0.85), rect: [30, 300, 240, 54] },
];
for (const spec of pagesSpec) {
  const page = pdf.addPage([300, 400]);
  page.drawRectangle({ x: spec.rect[0], y: spec.rect[1], width: spec.rect[2], height: spec.rect[3], color: spec.color });
  page.drawText(spec.heading, { x: 44, y: 318, size: 17, font: bold, color: rgb(1, 1, 1) });
  spec.body.forEach((line, i) => {
    page.drawText(line, { x: 44, y: 260 - i * 28, size: 15, font, color: rgb(0.08, 0.1, 0.14) });
  });
  // a rule under body for visual distinction in renders
  page.drawRectangle({ x: 44, y: 160, width: 212, height: 2, color: spec.color });
}
const bytes = await pdf.save();
const pdfPath = path.join(outDir, 'three-page-review.pdf');
await writeFile(pdfPath, bytes);
await writeFile(path.join(scratchDir, 'three-page-review.pdf'), bytes);
console.log('pdf bytes', bytes.length);

// Re-read with pdfjs-dist as workspace does (local-pdf.ts: getDocument, checkPageCount default 100)
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const doc = await task.promise;
console.log('numPages', doc.numPages);
const facts = [];
for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const vp1 = page.getViewport({ scale: 1 });
  const text = await page.getTextContent();
  const strings = text.items.flatMap((it) => ('str' in it && it.str ? [it.str] : []));
  console.log(`page ${n}: viewport ${vp1.width}x${vp1.height} text=${JSON.stringify(strings)}`);
  facts.push({ page: n, widthPt: vp1.width, heightPt: vp1.height, text: strings });
  page.cleanup();
}

// Render each page at scale 2 (600x800) via pdfjs + @napi-rs/canvas, white background like local-pdf page.render background:'#fff'
const canvasFactory = {
  create(w, h) { const c = createCanvas(w, h); return { canvas: c, context: c.getContext('2d') }; },
  reset(pair, w, h) { pair.canvas.width = w; pair.canvas.height = h; },
  destroy(pair) { pair.canvas.width = 0; pair.canvas.height = 0; pair.canvas = null; pair.context = null; },
};
const SCALE = 2;
for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale: SCALE });
  const pair = canvasFactory.create(Math.floor(viewport.width), Math.floor(viewport.height));
  const ctx = pair.context;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pair.canvas.width, pair.canvas.height);
  await page.render({ canvasContext: ctx, canvas: pair.canvas, viewport, background: '#ffffff' }).promise;
  const png = pair.canvas.toBuffer('image/png');
  const meta = await sharp(png).metadata();
  const name = `page-${n}.png`;
  await writeFile(path.join(outDir, name), png);
  await writeFile(path.join(scratchDir, name), png);
  console.log(`${name}: ${meta.width}x${meta.height} ${png.length} bytes format=${meta.format}`);
  // sample a pixel inside the coloured heading band (x=10% , y=15% from top) to prove distinct pages
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sx = Math.floor(info.width * 0.5), sy = Math.floor(info.height * 0.12);
  const off = (sy * info.width + sx) * 4;
  console.log(`  band pixel @(${sx},${sy}) = [${data[off]},${data[off+1]},${data[off+2]},${data[off+3]}]`);
  page.cleanup();
}
await task.destroy();
await writeFile(path.join(scratchDir, 'facts.json'), JSON.stringify({ pdfBytes: bytes.length, numPages: doc.numPages, pages: facts }, null, 2));
console.log('done');
