import { PDFDocument, StandardFonts, rgb, PDFName, PDFDict } from 'pdf-lib';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url)); // .scratch/fill-pdf-form-probe
const repo = path.resolve(here, '..', '..');
const publicDir = path.join(repo, 'public', 'examples', 'fill-pdf-form');
await mkdir(here, { recursive: true });
await mkdir(publicDir, { recursive: true });

const FIELD = 'fullname';
const TYPED = 'Maya Patel';
const CHECKBOX = 'subscribe';
const DROPDOWN = 'office';
const DROPDOWN_VALUE = 'South';
const RADIO = 'plan';
const RADIO_VALUE = 'Pro';

// --- 1. Create synthetic PDF with real AcroForm fields ---
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([612, 792]);
page.drawText('Minimal example form', { x: 50, y: 720, size: 18, font, color: rgb(0, 0, 0) });
page.drawText('Full name:', { x: 50, y: 670, size: 12, font });
page.drawText('Subscribe:', { x: 50, y: 620, size: 12, font });
page.drawText('Office:', { x: 50, y: 570, size: 12, font });
page.drawText('Plan:', { x: 50, y: 520, size: 12, font });

const form = pdf.getForm();
const textField = form.createTextField(FIELD);
textField.addToPage(page, { x: 140, y: 660, width: 220, height: 24 });

const checkBox = form.createCheckBox(CHECKBOX);
checkBox.addToPage(page, { x: 140, y: 610, width: 20, height: 20 });

const dropdown = form.createDropdown(DROPDOWN);
dropdown.setOptions(['North', 'South']);
dropdown.addToPage(page, { x: 140, y: 560, width: 140, height: 24 });

const radio = form.createRadioGroup(RADIO);
radio.addOptionToPage('Basic', page, { x: 140, y: 510, width: 16, height: 16 });
radio.addOptionToPage('Pro', page, { x: 200, y: 510, width: 16, height: 16 });

// No flattening, no updateFieldAppearances call here: plain save of input.
const inputBytes = await pdf.save();
const inputName = 'minimal-form.pdf';
await writeFile(path.join(here, inputName), inputBytes);
await writeFile(path.join(publicDir, inputName), inputBytes);
console.log(`input ${inputName}: ${inputBytes.length} bytes`);

// --- 2. Fill the same way fill-form-workspace.ts apply() + edit-pdf.ts savePdf() do ---
// workspace apply(): PDFTextField -> field.setText(v); PDFCheckBox -> field.check()/uncheck();
// PDFDropdown (single) / PDFRadioGroup -> field.select(v)
// savePdf(): pdf.save() only — no flatten call anywhere in fill-form-workspace.ts or savePdf().
const reloadedForFill = await PDFDocument.load(inputBytes);
const fillForm = reloadedForFill.getForm();
fillForm.getTextField(FIELD).setText(TYPED);
fillForm.getCheckBox(CHECKBOX).check();
fillForm.getDropdown(DROPDOWN).select(DROPDOWN_VALUE);
fillForm.getRadioGroup(RADIO).select(RADIO_VALUE);
const outputBytes = await reloadedForFill.save(); // mirrors savePdf() in edit-pdf.ts:27
// workspace filename: `${pdfStem(file.name)}-filled.pdf` (fill-form-workspace.ts:230), pdfStem strips extension
const stem = inputName.replace(/\.[^.]+$/, '').trim() || 'document';
const outputName = `${stem}-filled.pdf`;
await writeFile(path.join(here, outputName), outputBytes);
await writeFile(path.join(publicDir, outputName), outputBytes);
console.log(`output ${outputName}: ${outputBytes.length} bytes`);

// --- 3. Reload and read back ---
const filled = await PDFDocument.load(outputBytes);
const f = filled.getForm();
console.log(`readback ${FIELD} = ${JSON.stringify(f.getTextField(FIELD).getText())}`);
console.log(`readback ${CHECKBOX} isChecked = ${f.getCheckBox(CHECKBOX).isChecked()}`);
console.log(`readback ${DROPDOWN} getSelected = ${JSON.stringify(f.getDropdown(DROPDOWN).getSelected())}`);
console.log(`readback ${RADIO} getSelected = ${JSON.stringify(f.getRadioGroup(RADIO).getSelected())}`);
const fields = f.getFields();
console.log(`readback fieldCount = ${fields.length}`);
for (const field of fields) {
  console.log(`readback field ${field.getName()} (${field.constructor.name})`);
}
// Fields still present after save => not flattened (workspace never calls flatten()).
console.log(`readback catalog has AcroForm = ${filled.catalog.has(PDFName.of('AcroForm'))}`);

// --- 4. No-fields PDF behaviour (mirrors workspace AcroForm check) ---
const plain = await PDFDocument.create();
plain.addPage([300, 200]).drawText('No form here', { x: 20, y: 150, size: 14, font: await plain.embedFont(StandardFonts.Helvetica) });
const plainBytes = await plain.save();
await writeFile(path.join(here, 'no-fields.pdf'), plainBytes);
console.log(`plain no-fields.pdf: ${plainBytes.length} bytes`);
const plainReloaded = await PDFDocument.load(plainBytes);
// Workspace: pdf.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict) -> falsy => throws
// 'Choose a PDF with standard interactive form fields.' (fill-form-workspace.ts:21-22)
const acro = plainReloaded.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
console.log(`plain AcroForm lookup = ${acro ? 'present' : 'missing (workspace throws: Choose a PDF with standard interactive form fields.)'}`);
console.log(`plain fieldCount = ${plainReloaded.getForm().getFields().length} (workspace would then throw: This PDF has no supported editable fields. if AcroForm existed but empty)`);

// --- 5. Multiselect dropdown check (workspace excludes it) ---
const multiPdf = await PDFDocument.create();
const mp = multiPdf.addPage([400, 400]);
const mf = multiPdf.getForm();
const multi = mf.createDropdown('picks');
multi.setOptions(['North', 'South']);
multi.enableMultiselect();
multi.addToPage(mp, { x: 50, y: 200, width: 140, height: 24 });
console.log(`multiselect picks isMultiselect = ${multi.isMultiselect()} (workspace condition PDFDropdown && !isMultiselect excludes it -> skipped as 'unsupported control type')`);

// Sanity: re-read public copies exist
const pubIn = await readFile(path.join(publicDir, inputName));
const pubOut = await readFile(path.join(publicDir, outputName));
console.log(`public input bytes=${pubIn.length} output bytes=${pubOut.length}`);
console.log(`typed value expected=${JSON.stringify(TYPED)}`);
