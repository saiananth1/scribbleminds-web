import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import PDFWriterPkg from 'pdf-lib/cjs/core/writers/PDFWriter.js';
const PDFWriter = PDFWriterPkg.default;
import fs from 'node:fs';

const src = new URL('./fixtures/xfa-form.pdf', import.meta.url);
const pdf = await PDFDocument.load(fs.readFileSync(src));
pdf.getForm().acroForm.dict.set(PDFName.of('XFA'), PDFString.of('fake-xfa-packet'));
await pdf.flush();
const bytes = await PDFWriter.forContext(pdf.context, 50).serializeToBuffer();
fs.writeFileSync(new URL('./fixtures/xfa-form-real.pdf', import.meta.url), bytes);

const check = await PDFDocument.load(bytes);
console.log('AcroForm keys:', [...check.getForm().acroForm.dict.keys()].map((k) => k.toString()));
