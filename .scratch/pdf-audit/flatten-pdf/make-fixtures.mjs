import fs from 'node:fs';
import path from 'node:path';
import {
  PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFString, StandardFonts, rgb,
  PDFTextField, PDFCheckBox, PDFDropdown,
} from 'pdf-lib';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/flatten-pdf/fixtures';
fs.mkdirSync(FIX, { recursive: true });

// 1. Filled form: values + regenerated appearances (font embedded).
{
  const doc = await PDFDocument.load(fs.readFileSync(path.join(CORPUS, 'acroform.pdf')));
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  form.getTextField('person.name').setText('Alex Morgan');
  form.getCheckBox('person.agree').check();
  form.getDropdown('person.country').select('Canada');
  form.updateFieldAppearances(font);
  fs.writeFileSync(path.join(FIX, 'filled-form.pdf'), await doc.save());
}

// 2. Annotations: Link + Text + Square on a page that also has a filled widget.
{
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 500]);
  page.drawText('Annotation fixture', { x: 40, y: 450, size: 16 });
  page.drawRectangle({ x: 40, y: 300, width: 120, height: 30, borderWidth: 1, borderColor: rgb(0, 0, 0) });

  const link = doc.context.obj({
    Type: 'Annot', Subtype: 'Link', Rect: [40, 340, 160, 360],
    Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: 'https://example.com/help' },
  });
  const text = doc.context.obj({
    Type: 'Annot', Subtype: 'Text', Rect: [200, 340, 220, 360], Contents: 'A sticky note', Name: 'Note',
  });
  const square = doc.context.obj({
    Type: 'Annot', Subtype: 'Square', Rect: [40, 200, 160, 240], C: [1, 0, 0],
  });
  page.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(link), doc.context.register(text), doc.context.register(square)]));

  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const field = form.createTextField('notes.comment');
  field.setText('Widget value');
  field.addToPage(page, { x: 40, y: 100, width: 200, height: 24, font });
  fs.writeFileSync(path.join(FIX, 'annotations.pdf'), await doc.save());
}

// 3. Nested form: parent node with two child fields under it (Kids hierarchy).
{
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 500]);
  page.drawText('Nested form fixture', { x: 40, y: 450, size: 16 });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const a = form.createTextField('street');
  a.setText('1 Main Street');
  a.addToPage(page, { x: 40, y: 350, width: 250, height: 24, font });
  const b = form.createTextField('city');
  b.setText('Springfield');
  b.addToPage(page, { x: 40, y: 300, width: 250, height: 24, font });

  const acro = doc.catalog.lookup(PDFName.of('AcroForm'), PDFDict);
  const fields = acro.lookup(PDFName.of('Fields'), PDFArray);
  const refA = fields.get(0);
  const refB = fields.get(1);
  const parent = doc.context.obj({ FT: 'Tx', Kids: [refA, refB] });
  parent.set(PDFName.of('T'), PDFString.of('address'));
  const parentRef = doc.context.register(parent);
  // reparent: remove T from children, set Parent
  for (const ref of [refA, refB]) {
    const d = doc.context.lookup(ref, PDFDict);
    d.set(PDFName.of('Parent'), parentRef);
  }
  fields.set(0, parentRef);
  fields.remove(1);
  fs.writeFileSync(path.join(FIX, 'nested-form.pdf'), await doc.save({ updateFieldAppearances: false }));
}

// 4. Form with a value but no saved appearance (filled via low-level, no updateFieldAppearances).
{
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 500]);
  const form = doc.getForm();
  const field = form.createTextField('mystery');
  field.addToPage(page, { x: 40, y: 100, width: 200, height: 24 });
  field.setText('No appearance here');
  // strip widget appearance streams
  for (const w of field.acroField.getWidgets()) {
    w.dict.delete(PDFName.of('AP'));
  }
  fs.writeFileSync(path.join(FIX, 'form-no-appearance.pdf'), await doc.save({ updateFieldAppearances: false }));
}

console.log('fixtures written to', FIX);
