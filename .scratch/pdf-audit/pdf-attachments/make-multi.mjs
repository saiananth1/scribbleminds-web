import { PDFDocument, StandardFonts } from 'pdf-lib';
import fs from 'node:fs/promises';

const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const page = doc.addPage([612, 792]);
page.drawText('Multi attachment host', { x: 40, y: 700, size: 14, font });
await doc.attach(Buffer.from('alpha content'), 'alpha.txt', { mimeType: 'text/plain' });
await doc.attach(Buffer.from('beta content'), 'beta.csv', { mimeType: 'text/csv' });
await fs.writeFile('.scratch/pdf-audit/pdf-attachments/multi-attachment.pdf', await doc.save());
console.log('written');
