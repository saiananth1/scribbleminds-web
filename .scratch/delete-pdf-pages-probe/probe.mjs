// Probe for delete-pdf-pages landing guide.
// Creates a 5-page synthetic PDF (distinct text P1..P5), deletes pages 2 and 4
// using the same copyPages approach as src/tools/pdf/edit-pdf.ts copyPdfPages():
//   output = PDFDocument.create(); copied = output.copyPages(source, keptIndices0Based);
//   for (page of copied) output.addPage(page);
// (edit-pdf.ts maps 1-based page numbers to 0-based indices: number - 1.)
// Reloads the output with pdfjs-dist and prints kept page texts + byte sizes
// before/after. Writes the genuine example files the landing page links to.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.join(root, 'public/examples/delete-pdf-pages');
await mkdir(outDir, { recursive: true });

const labels = ['P1', 'P2', 'P3', 'P4', 'P5'];
const pageLines = labels.map((label) => `${label} kept-page-marker-${label}`);

async function buildInput() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const [i, line] of pageLines.entries()) {
    const page = pdf.addPage([240, 360]);
    page.drawText(line, { x: 24, y: 300, size: 14, font, color: rgb(0, 0, 0) });
    page.drawText(`synthetic page ${i + 1} of 5`, { x: 24, y: 270, size: 10, font });
  }
  return pdf.save();
}

async function copyPdfPages(source, numbers) {
  // Mirrors edit-pdf.ts copyPdfPages exactly.
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, numbers.map((n) => n - 1));
  for (const page of pages) output.addPage(page);
  return output;
}

async function readTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(' '));
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

const inputBytes = await buildInput();
const source = await PDFDocument.load(inputBytes, { updateMetadata: false, throwOnInvalidObject: true });
const kept = [1, 3, 5]; // pages 2 and 4 are checked for deletion; unchecked pages are kept
const outputDoc = await copyPdfPages(source, kept);
const outputBytes = await outputDoc.save();

// Determinism re-run: same input, same copy, seconds later — compare hashes.
const source2 = await PDFDocument.load(inputBytes, { updateMetadata: false, throwOnInvalidObject: true });
const outputBytes2 = await (await copyPdfPages(source2, kept)).save();
const hash = (b) => createHash('sha256').update(b).digest('hex');

const inputPath = path.join(outDir, 'five-pages.pdf');
const outputPath = path.join(outDir, 'five-pages-pages-deleted.pdf');
await writeFile(inputPath, inputBytes);
await writeFile(outputPath, outputBytes);

console.log(JSON.stringify({
  input: { file: 'public/examples/delete-pdf-pages/five-pages.pdf', pages: 5, bytes: inputBytes.length, texts: await readTexts(inputBytes) },
  deletedPagesChecked: [2, 4],
  keptPages: kept,
  output: { file: 'public/examples/delete-pdf-pages/five-pages-pages-deleted.pdf', pages: 3, bytes: outputBytes.length, texts: await readTexts(outputBytes) },
  reductionBytes: inputBytes.length - outputBytes.length,
  reductionPercent: Math.round(((inputBytes.length - outputBytes.length) / inputBytes.length) * 1000) / 10,
  rerunIdentical: hash(outputBytes) === hash(outputBytes2),
  outputSha256: hash(outputBytes),
}, null, 2));
