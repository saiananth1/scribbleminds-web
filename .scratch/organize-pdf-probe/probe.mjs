import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

// Before order: page numbers are positions in the file (1-based), texts distinct per page.
const labels = ['Alpha', 'Beta', 'Appendix', 'Cover'];

async function makePdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    const page = pdf.addPage([240, 360]);
    page.drawText(label, { x: 60, y: 240, font, size: 14 });
  }
  return pdf;
}

// Same approach as src/tools/pdf/edit-pdf.ts copyPdfPages():
//   output.copyPages(source, numbers.map((number) => number - 1)); addPage each in order
async function copyPdfPages(source, numbers) {
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, numbers.map((number) => number - 1));
  for (const page of pages) output.addPage(page);
  return output;
}

async function textsOf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const texts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(''));
    }
    return texts;
  } finally {
    await task.destroy();
  }
}

const source = await makePdf();
const sourceBytes = await source.save();
await mkdir(here, { recursive: true });
await writeFile(path.join(here, 'before.pdf'), sourceBytes);

// Cover is page 4 (last). Move it to front: order [4, 1, 2, 3] in 1-based source numbers.
const wanted = [4, 1, 2, 3];
const output = await copyPdfPages(source, wanted);
const outputBytes = await output.save();
await writeFile(path.join(here, 'after-cover-first.pdf'), outputBytes);

console.log('labels (source pages 1-4):', labels.join(', '));
console.log('before texts:', JSON.stringify(await textsOf(sourceBytes)));
console.log('before bytes:', sourceBytes.length);
console.log('wanted source order (1-based):', wanted.join(', '));
console.log('after texts:', JSON.stringify(await textsOf(outputBytes)));
console.log('after bytes:', outputBytes.length);
console.log('after pages:', output.getPageCount());
console.log('delta bytes:', outputBytes.length - sourceBytes.length);
