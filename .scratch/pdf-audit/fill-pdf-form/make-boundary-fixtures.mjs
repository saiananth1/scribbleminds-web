import { PDFDocument, StandardFonts, PDFName, PDFString } from 'pdf-lib';
import fs from 'node:fs';

const outDir = new URL('./fixtures/', import.meta.url);
fs.mkdirSync(outDir, { recursive: true });

async function makePagesForm(pages, fieldPage = 0) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const form = pdf.getForm();
  for (let i = 0; i < pages; i += 1) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`Page ${i + 1}`, { x: 50, y: 800, size: 16, font });
  }
  const field = form.createTextField('page_note');
  field.addToPage(pdf.getPage(fieldPage), { x: 50, y: 700, width: 300, height: 24, font });
  return pdf.save();
}

fs.writeFileSync(new URL('multipage-form.pdf', outDir), await makePagesForm(3, 1));
fs.writeFileSync(new URL('thirty-pages-form.pdf', outDir), await makePagesForm(30, 29));
fs.writeFileSync(new URL('thirty-one-pages-form.pdf', outDir), await makePagesForm(31, 30));

// XFA-marked form
{
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]);
  const form = pdf.getForm();
  const field = form.createTextField('xfa_field');
  field.addToPage(page, { x: 50, y: 700, width: 300, height: 24, font });
  form.acroForm.dict.set(PDFName.of('XFA'), PDFString.of('fake-xfa-packet'));
  fs.writeFileSync(new URL('xfa-form.pdf', outDir), await pdf.save());
}

// 201 fields -> over the 200 supported field cap
{
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]);
  const form = pdf.getForm();
  for (let i = 0; i < 201; i += 1) {
    const field = form.createTextField(`field_${i}`);
    field.addToPage(page, { x: 20 + (i % 5) * 100, y: 800 - Math.floor(i / 5) * 18, width: 80, height: 14, font });
  }
  fs.writeFileSync(new URL('fields-201.pdf', outDir), await pdf.save());
}

// encrypted via pdf-lib is not available; skip.

console.log('extra fixtures written');
