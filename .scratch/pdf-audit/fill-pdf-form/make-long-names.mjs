import { PDFDocument, StandardFonts } from 'pdf-lib';
import fs from 'node:fs';

const outDir = new URL('./fixtures/', import.meta.url);
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([595, 842]);
page.drawText('Long field names', { x: 50, y: 800, size: 14, font });
const form = pdf.getForm();
const longName = 'very_long_field_name_without_any_spaces_' + 'x'.repeat(120);
const longSpaced = 'This is a field label that is extremely long and contains many words so it must wrap somewhere';
const a = form.createTextField(longName);
a.addToPage(page, { x: 50, y: 740, width: 300, height: 24, font });
const b = form.createTextField(longSpaced);
b.addToPage(page, { x: 50, y: 700, width: 300, height: 24, font });
const c = form.createTextField('applicantAddressLine1PostalCode');
c.addToPage(page, { x: 50, y: 660, width: 300, height: 24, font });
fs.writeFileSync(new URL('long-names.pdf', outDir), await pdf.save());
console.log('long-names.pdf written');
