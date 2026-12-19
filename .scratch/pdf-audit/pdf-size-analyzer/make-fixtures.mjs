import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFileSync } from 'node:fs';

// A plain one-page PDF with a standard font, saved with pdf-lib defaults
// (useObjectStreams: true). This is the same layout many real generators emit.
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const page = doc.addPage([595, 842]);
page.drawText('Hello font audit', { x: 60, y: 760, size: 24, font, color: rgb(0, 0, 0) });
writeFileSync('.scratch/pdf-audit/pdf-size-analyzer/font-objstm.pdf', await doc.save());

// Zero-page document.
const empty = await PDFDocument.create();
writeFileSync('.scratch/pdf-audit/pdf-size-analyzer/zero-page.pdf', await empty.save());
console.log('written');
