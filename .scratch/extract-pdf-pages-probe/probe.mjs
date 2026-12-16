// Probe for extract-pdf-pages landing. Mirrors src/tools/pdf/edit-pdf.ts:
// copyPdfPages(source, numbers) -> PDFDocument.create() + copyPages(source, numbers.map(n=>n-1)) + addPage in order.
// Combined name: `${pdfStem(file.name)}-extracted.pdf` (edit-pdf.ts:118-119)
// Separate name: `${pdfStem(filename)}-page-${source}.pdf` (edit-pdf.ts:133), capped slice(0,30) (pdfLimits.exports)
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const STEM = 'field-notes';

// 5 synthetic pages, distinct heading + detail line, distinct accent colour.
// Page 4 is a different size (320x440 vs 360x480) to prove dims are copied per page.
const pagesSpec = [
  { head: 'Field Notes', detail: 'Cover: orchard survey', w: 360, h: 480, c: [0.85, 0.85, 0.85] },
  { head: 'Orchard count', detail: 'Alpha row: 42 trees', w: 360, h: 480, c: [0.20, 0.55, 0.25] },
  { head: 'Irrigation log', detail: 'Bravo channel: open', w: 360, h: 480, c: [0.20, 0.40, 0.85] },
  { head: 'Harvest tally', detail: 'Charlie crates: 17', w: 320, h: 440, c: [0.85, 0.55, 0.15] },
  { head: 'Market prices', detail: 'Delta stand: cherries', w: 360, h: 480, c: [0.70, 0.20, 0.35] },
];

const src = await PDFDocument.create();
const font = await src.embedFont(StandardFonts.Helvetica);
const bold = await src.embedFont(StandardFonts.HelveticaBold);
for (const [i, s] of pagesSpec.entries()) {
  const page = src.addPage([s.w, s.h]);
  page.drawRectangle({ x: 24, y: s.h - 64, width: s.w - 48, height: 28, color: rgb(...s.c) });
  page.drawText(s.head, { x: 32, y: s.h - 110, size: 18, font: bold, color: rgb(0.02, 0.11, 0.17) });
  page.drawText(s.detail, { x: 32, y: s.h - 136, size: 11, font, color: rgb(0.25, 0.25, 0.25) });
  page.drawText(`Source page ${i + 1} of 5`, { x: 32, y: 36, size: 9, font, color: rgb(0.45, 0.45, 0.45) });
}
const srcBytes = await src.save();
await writeFile(path.join(dir, 'field-notes.pdf'), srcBytes);

// Mirror copyPdfPages (edit-pdf.ts:74-79)
async function copyPdfPages(source, numbers) {
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, numbers.map((n) => n - 1));
  for (const p of pages) output.addPage(p);
  return output;
}
// Reload source the way loadEditablePdf does (updateMetadata:false)
const loaded = await PDFDocument.load(srcBytes, { updateMetadata: false, throwOnInvalidObject: true });

// Selection: pages 2 and 4 checked (document order, as pages.filter(checked) yields in workspace.ts/edit-pdf.ts)
const picked = [2, 4];

// Combined (default)
const combined = await copyPdfPages(loaded, picked);
const combinedBytes = await combined.save();
const combinedName = `${STEM}-extracted.pdf`;
await writeFile(path.join(dir, combinedName), combinedBytes);

// Separate (one per page, named after source page number)
const separate = [];
for (const source of picked) {
  const out = await copyPdfPages(loaded, [source]);
  const bytes = await out.save();
  const name = `${STEM}-page-${source}.pdf`;
  await writeFile(path.join(dir, name), bytes);
  separate.push({ name, bytes: bytes.byteLength, note: `Page ${source} · 1 page` });
}

async function describePdfLib(name) {
  const bytes = await readFile(path.join(dir, name));
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return {
    name,
    bytes: bytes.byteLength,
    pageCount: doc.getPageCount(),
    sizes: doc.getPages().map((p) => `${p.getWidth()}x${p.getHeight()}`),
    rotations: doc.getPages().map((p) => p.getRotation().angle),
  };
}
async function textsOf(name) {
  const bytes = await readFile(path.join(dir, name));
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      // join with ' | ' between items so line breaks are visible in the log
      out.push(content.items.filter((it) => 'str' in it && it.str).map((it) => it.str).join(' | '));
      page.cleanup();
    }
    return out;
  } finally { await task.destroy(); }
}

const report = {
  source: await describePdfLib('field-notes.pdf'),
  sourceTexts: await textsOf('field-notes.pdf'),
  combined: await describePdfLib(combinedName),
  combinedTexts: await textsOf(combinedName),
  separate: [],
};
for (const s of separate) {
  report.separate.push({ ...(await describePdfLib(s.name)), texts: await textsOf(s.name), note: s.note });
}
console.log(JSON.stringify(report, null, 2));
await writeFile(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
