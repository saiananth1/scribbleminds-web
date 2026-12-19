import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'node:fs';

const outDir = new URL('./fixtures/', import.meta.url);
fs.mkdirSync(outDir, { recursive: true });

async function baseDoc() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText('Extra form fixture', { x: 50, y: 800, size: 18, font });
  return { pdf, page, font };
}

// 1. Multi-field: text (single + multiline), checkbox, dropdown, radio group, required text, maxLength text.
{
  const { pdf, page, font } = await baseDoc();
  const form = pdf.getForm();
  let y = 720;
  const text = form.createTextField('applicant_name');
  text.addToPage(page, { x: 50, y, width: 300, height: 24, font });
  text.setFontSize(12);
  y -= 50;
  const multi = form.createTextField('address_notes');
  multi.enableMultiline();
  multi.addToPage(page, { x: 50, y: y - 30, width: 300, height: 70, font });
  y -= 130;
  const max = form.createTextField('short_code');
  max.setMaxLength(5);
  max.addToPage(page, { x: 50, y, width: 120, height: 24, font });
  y -= 50;
  const required = form.createTextField('required_email');
  required.enableRequired();
  required.addToPage(page, { x: 50, y, width: 300, height: 24, font });
  y -= 50;
  const check = form.createCheckBox('subscribe');
  check.addToPage(page, { x: 50, y, width: 18, height: 18 });
  y -= 50;
  const drop = form.createDropdown('color_choice');
  drop.addOptions(['Red', 'Green', 'Blue']);
  drop.addToPage(page, { x: 50, y, width: 200, height: 24, font });
  y -= 50;
  const radio = form.createRadioGroup('size_choice');
  radio.addOptionToPage('Small', page, { x: 50, y, width: 16, height: 16 });
  radio.addOptionToPage('Medium', page, { x: 90, y, width: 16, height: 16 });
  radio.addOptionToPage('Large', page, { x: 130, y, width: 16, height: 16 });
  page.drawText('Small', { x: 70, y: y + 2, size: 12, font });
  page.drawText('Medium', { x: 110, y: y + 2, size: 12, font });
  page.drawText('Large', { x: 150, y: y + 2, size: 12, font });
  fs.writeFileSync(new URL('multi-field.pdf', outDir), await pdf.save());
}

// 2. Unicode + long values friendly form.
{
  const { pdf, page, font } = await baseDoc();
  const form = pdf.getForm();
  const name = form.createTextField('full_name');
  name.addToPage(page, { x: 50, y: 700, width: 400, height: 24, font });
  const note = form.createTextField('long_note');
  note.enableMultiline();
  note.addToPage(page, { x: 50, y: 550, width: 400, height: 120, font });
  const drop = form.createDropdown('country');
  drop.addOptions(['United Kingdom', 'Côte d’Ivoire', '日本', 'United States']);
  drop.addToPage(page, { x: 50, y: 500, width: 200, height: 24, font });
  fs.writeFileSync(new URL('unicode-long.pdf', outDir), await pdf.save());
}

// 3. Unsupported controls: option list, push button, signature -> should be skipped with notice.
{
  const { pdf, page, font } = await baseDoc();
  const form = pdf.getForm();
  const text = form.createTextField('plain_text');
  text.addToPage(page, { x: 50, y: 700, width: 300, height: 24, font });
  const list = form.createOptionList('pick_many');
  list.addOptions(['One', 'Two', 'Three']);
  list.addToPage(page, { x: 50, y: 600, width: 150, height: 60, font });
  const push = form.createButton('just_a_button');
  push.addToPage('Press me', page, { x: 50, y: 500, width: 100, height: 30, font });
  const multi = form.createDropdown('pick_many_dropdown');
  multi.addOptions(['Alpha', 'Beta']);
  multi.enableMultiselect();
  multi.addToPage(page, { x: 50, y: 440, width: 150, height: 24, font });
  fs.writeFileSync(new URL('unsupported-controls.pdf', outDir), await pdf.save());
}

// 4. Read-only field + duplicate-ish names.
{
  const { pdf, page, font } = await baseDoc();
  const form = pdf.getForm();
  const ro = form.createTextField('locked_field');
  ro.addToPage(page, { x: 50, y: 700, width: 300, height: 24, font });
  ro.enableReadOnly();
  const normal = form.createTextField('editable');
  normal.addToPage(page, { x: 50, y: 650, width: 300, height: 24, font });
  fs.writeFileSync(new URL('readonly.pdf', outDir), await pdf.save());
}

console.log('fixtures written to', outDir.pathname);
