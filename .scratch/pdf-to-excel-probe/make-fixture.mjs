// Deterministic text-PDF fixture for the pdf-to-excel landing spec.
// Same construction as tests/office-suite.spec.ts makePdfBytes (pdf-lib,
// Helvetica, letter page). Generates twice and compares hashes: pdf-lib save
// output must be byte-identical for a fixed page/font/text sequence.
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const LINES = [
  'Scribbleminds PDF to Excel check',
  'Item            Quantity      Price',
  'Cafe summary line for the excel export check.',
  'Total row: reconcile against the source PDF.',
];

async function makePdfBytes(lines) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([612, 792]);
  lines.forEach((line, index) => {
    page.drawText(line, { x: 72, y: 720 - index * 24, size: 14, font });
  });
  return Buffer.from(await pdf.save());
}

const a = await makePdfBytes(LINES);
const b = await makePdfBytes(LINES);
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
console.log('run A bytes:', a.length, 'sha256:', hash(a));
console.log('run B bytes:', b.length, 'sha256:', hash(b));
console.log('byte-identical across runs:', a.equals(b));
console.log('magic:', a.subarray(0, 5).toString());

const scratchPdf = new URL('./export.pdf', import.meta.url);
writeFileSync(scratchPdf, a);
const fixturePdf = new URL('../../tests/fixtures/examples/pdf-to-excel/export.pdf', import.meta.url);
copyFileSync(scratchPdf, fixturePdf);
console.log('fixture written:', fixturePdf.pathname, readFileSync(fixturePdf).length, 'bytes');
