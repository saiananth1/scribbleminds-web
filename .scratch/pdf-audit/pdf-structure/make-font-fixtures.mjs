import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'node:fs';

async function make(name, useObjectStreams) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const page = doc.addPage();
  page.drawText('Hello font fixture', { x: 50, y: 700, size: 20, font, color: rgb(0, 0, 0) });
  const bytes = await doc.save({ useObjectStreams });
  fs.writeFileSync(`.scratch/pdf-audit/pdf-structure/${name}`, bytes);
  const tail = new TextDecoder('latin1').decode(bytes);
  console.log(name, 'size', bytes.length, 'ObjStm:', /\/ObjStm/.test(tail), 'literal BaseFont:', /\/BaseFont\s*\//.test(tail));
}
await make('font-uncompressed.pdf', false);
await make('font-compressed.pdf', true);
