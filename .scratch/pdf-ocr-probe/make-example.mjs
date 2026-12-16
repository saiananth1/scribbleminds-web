// Build the published worked-example assets from the probe-verified scan image:
// an image-only (no text layer) 1-page PDF whose only text is the words in the
// embedded PNG, plus that PNG itself for the landing figure.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const scanPng = fileURLToPath(new URL('scan-960x240.png', import.meta.url));
const bytes = await readFile(scanPng);

const pdf = await PDFDocument.create();
const page = pdf.addPage([400, 500]);
const image = await pdf.embedPng(bytes);
page.drawImage(image, { x: 40, y: 340, width: 320, height: 80 });
const saved = await pdf.save();

const pub = (name) => fileURLToPath(new URL(`../../public/examples/pdf-ocr/${name}`, import.meta.url));
await writeFile(pub('scanned-invoice.png'), bytes);
await writeFile(pub('scanned-invoice.pdf'), saved);
console.log('scanned-invoice.png', bytes.length, 'bytes');
console.log('scanned-invoice.pdf', saved.length, 'bytes');

// Guard: the published example must carry no selectable text (a true scan),
// so hasPageText() in the tool sends it to OCR.
const task = getDocument({ data: new Uint8Array(saved) });
try {
  const doc = await task.promise;
  const content = await (await doc.getPage(1)).getTextContent();
  const text = content.items.flatMap((i) => ('str' in i ? [i.str] : [])).join(' ');
  console.log('text layer in example PDF:', JSON.stringify(text));
  console.log('pages:', doc.numPages);
} finally {
  await task.destroy();
}
