import { PDFDocument, StandardFonts, PDFName, PDFHexString } from 'pdf-lib';
import fs from 'node:fs';

const outDir = new URL('./fixtures/', import.meta.url);
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([595, 842]);
page.drawText('Dropdown with export/display pairs', { x: 50, y: 800, size: 14, font });
const form = pdf.getForm();
const dropdown = form.createDropdown('state');
dropdown.addToPage(page, { x: 50, y: 740, width: 200, height: 24, font });
dropdown.acroField.setOptions([
  { value: PDFHexString.fromText('CA'), display: PDFHexString.fromText('California') },
  { value: PDFHexString.fromText('NY'), display: PDFHexString.fromText('New York') },
]);
dropdown.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText('CA'));
const text = form.createTextField('note');
text.addToPage(page, { x: 50, y: 700, width: 300, height: 24, font });
fs.writeFileSync(new URL('dropdown-display.pdf', outDir), await pdf.save({ updateFieldAppearances: false }));
console.log('dropdown-display.pdf written');
