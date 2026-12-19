// Inspect the shared PDF corpus: page counts and extractable text per page.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const names = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
];

for (const name of names) {
  const bytes = await readFile(path.join(corpus, name));
  const row = { name, bytes: bytes.length };
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    row.pages = doc.getPageCount();
  } catch (error) {
    row.pdfLib = `ERR ${error.constructor?.name}: ${String(error.message).slice(0, 80)}`;
  }
  try {
    const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
    const doc = await task.promise;
    row.pdfjsPages = doc.numPages;
    const texts = [];
    for (let i = 1; i <= Math.min(3, doc.numPages); i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join(' ').trim().slice(0, 60));
    }
    row.textHead = texts;
    await task.destroy();
  } catch (error) {
    row.pdfjs = `ERR ${error?.name}: ${String(error?.message).slice(0, 80)}`;
  }
  console.log(JSON.stringify(row));
}
