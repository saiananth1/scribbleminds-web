// Probe for flatten-pdf form mode.
// Mirrors src/tools/definitions/flatten-pdf/processor.ts form branch exactly:
//   load with { updateMetadata:false, throwOnInvalidObject:true } (loadEditablePdf)
//   form.flatten({ updateFieldAppearances:false })
//   throw if any Widget annot remains
//   source.catalog.delete(AcroForm)
//   savePdf equivalent: pdf.save(), filename `${pdfStem(name)}-flattened.pdf`
// Image mode cannot run in Node (needs pdfjs canvas rendering in browser);
// it is described from processor code only, not probed here.
import { writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument, StandardFonts, PDFName, PDFDict, PDFArray, PDFString, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const OUT_INPUT = new URL('../../public/examples/flatten-pdf/completed-form.pdf', import.meta.url).pathname;
const OUT_OUTPUT = new URL('../../public/examples/flatten-pdf/completed-form-flattened.pdf', import.meta.url).pathname;
const PAGE_TEXT = 'Completed application';
const FIELD_TEXT = 'Alex Morgan';
const LINK_URL = 'https://example.com/application-help';
const NOTE_TEXT = 'Reviewer note: check totals';

function annotSubtypes(doc) {
  // pdf-lib view: after flatten the Annots array still holds refs whose objects
  // were removed (lookup returns undefined). Readers such as pdf.js ignore those
  // dangling refs; report them as '(removed)' rather than a subtype.
  const subtypes = [];
  for (const page of doc.getPages()) {
    const arr = page.node.Annots()?.asArray() ?? [];
    for (const ref of arr) {
      const obj = doc.context.indirectObjects.get(ref);
      if (!obj) { subtypes.push('(removed)'); continue; }
      subtypes.push(obj instanceof PDFDict ? (obj.get(PDFName.of('Subtype'))?.toString() ?? '(no-subtype)') : `(other:${obj.constructor.name})`);
    }
  }
  return subtypes;
}

function addAnnots(doc, page) {
  const ctx = doc.context;
  const linkAnnot = ctx.register(ctx.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: [45, 360, 270, 380],
    Border: [0, 0, 0],
    Contents: PDFString.of('Application help link'),
    A: { S: 'URI', URI: PDFString.of(LINK_URL) },
  }));
  const textAnnot = ctx.register(ctx.obj({
    Type: 'Annot',
    Subtype: 'Text',
    Rect: [355, 90, 375, 110],
    Contents: PDFString.of(NOTE_TEXT),
    Open: false,
  }));
  let annots = page.node.Annots();
  if (!annots) {
    annots = new PDFArray(ctx);
    page.node.set(PDFName.of('Annots'), ctx.register(annots));
    annots = page.node.Annots();
  }
  annots.push(linkAnnot);
  annots.push(textAnnot);
  return { linkAnnot, textAnnot };
}

async function buildInput() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 500]);
  page.drawText(PAGE_TEXT, { x: 45, y: 430, size: 20, font, color: rgb(0, 0, 0) });
  page.drawText('Original PDF text', { x: 45, y: 405, size: 12, font });
  page.drawText('Application help', { x: 45, y: 365, size: 12, font, color: rgb(0, 0, 1) });

  const form = doc.getForm();
  const name = form.createTextField('applicant_name');
  name.setText(FIELD_TEXT);
  name.addToPage(page, { x: 45, y: 300, width: 180, height: 32 });
  const agree = form.createCheckBox('agree');
  agree.check();
  agree.addToPage(page, { x: 45, y: 255, width: 20, height: 20 });
  const office = form.createDropdown('office');
  office.setOptions(['North', 'South']);
  office.select('South');
  office.addToPage(page, { x: 45, y: 210, width: 120, height: 28 });

  addAnnots(doc, page);
  // A real reader saving a completed form writes appearance streams; mirror that
  // so the processor's updateFieldAppearances:false path can succeed.
  form.updateFieldAppearances(font);
  return doc.save();
}

async function pdfjsRead(bytes, label) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    const annots = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const tc = await p.getTextContent();
      pages.push({ width: p.getViewport({ scale: 1 }).width, height: p.getViewport({ scale: 1 }).height,
        text: tc.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' | ') });
      const a = await p.getAnnotations();
      annots.push(a.map((x) => ({ subtype: x.subtype, contents: x.contents ?? null, url: x.url ?? null, fieldType: x.fieldType ?? null })));
    }
    const fields = await doc.getFieldObjects().catch((e) => `ERR:${e.message}`);
    return { numPages: doc.numPages, pages, annots, fields };
  } finally {
    await task.destroy();
  }
}

async function main() {
  await mkdir(new URL('../../public/examples/flatten-pdf', import.meta.url).pathname, { recursive: true });
  const inputBytes = await buildInput();
  await writeFile(OUT_INPUT, inputBytes);

  const before = await PDFDocument.load(inputBytes, { updateMetadata: false, throwOnInvalidObject: true });
  const beforeForm = before.getForm();
  const beforeReport = {
    bytes: inputBytes.length,
    pages: before.getPageCount(),
    pageSize: before.getPage(0).getSize(),
    fields: beforeForm.getFields().map((f) => f.getName()),
    annotSubtypes: annotSubtypes(before),
    hasAcroForm: !!before.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict),
    applicant: beforeForm.getTextField('applicant_name').getText(),
    agree: beforeForm.getCheckBox('agree').isChecked(),
    office: beforeForm.getDropdown('office').getSelected(),
  };

  // Mirror processor form branch
  const doc = await PDFDocument.load(inputBytes, { updateMetadata: false, throwOnInvalidObject: true });
  const form = doc.getForm();
  const entries = form.getFields();
  console.log('entries', entries.length, 'processor no-fields error would be:', entries.length === 0);
  form.flatten({ updateFieldAppearances: false });
  let widgetRemains = false;
  for (const page of doc.getPages()) {
    const arr = page.node.Annots()?.asArray() ?? [];
    if (arr.some((r) => doc.context.lookupMaybe(r, PDFDict)?.get(PDFName.of('Subtype')) === PDFName.of('Widget'))) widgetRemains = true;
  }
  console.log('widget remains after flatten (processor would throw):', widgetRemains);
  doc.catalog.delete(PDFName.of('AcroForm'));
  const outputBytes = await doc.save();
  await writeFile(OUT_OUTPUT, outputBytes);

  const after = await PDFDocument.load(outputBytes, { updateMetadata: false, throwOnInvalidObject: true });
  // Check AcroForm BEFORE getForm(): pdf-lib getForm() creates an empty AcroForm in memory.
  const afterHasAcroForm = !!after.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  const afterAnnots = annotSubtypes(after);
  let afterFields;
  try { afterFields = after.getForm().getFields().map((f) => f.getName()); } catch (e) { afterFields = `getForm threw: ${e.message}`; }
  const afterReport = {
    bytes: outputBytes.length,
    pages: after.getPageCount(),
    pageSize: after.getPage(0).getSize(),
    hasAcroFormBeforeGetForm: afterHasAcroForm,
    fieldsViaGetForm: afterFields,
    annotSubtypesPdfLibView: afterAnnots,
  };

  console.log('BEFORE', JSON.stringify(beforeReport, null, 2));
  console.log('AFTER(form-mode mirror)', JSON.stringify(afterReport, null, 2));
  console.log('filename pattern: completed-form.pdf -> completed-form-flattened.pdf (pdfStem + -flattened.pdf)');
  console.log('pdfjs BEFORE', JSON.stringify(await pdfjsRead(inputBytes), null, 2));
  console.log('pdfjs AFTER', JSON.stringify(await pdfjsRead(outputBytes), null, 2));

  // Failure mirror checks (conditions from processor.ts lines 23-36)
  const plain = await PDFDocument.create();
  plain.addPage([300, 200]);
  const plainBytes = await plain.save();
  const plainDoc = await PDFDocument.load(plainBytes, { updateMetadata: false, throwOnInvalidObject: true });
  console.log('FAILURE no-fields: fields=', plainDoc.getForm().getFields().length, '-> processor throws "This PDF has no standard form fields..."');

  const noAp = await PDFDocument.create();
  const f2 = await noAp.embedFont(StandardFonts.Helvetica);
  const p2 = noAp.addPage([400, 500]);
  p2.drawText('No appearance form', { x: 45, y: 430, size: 14, font: f2 });
  const tf = noAp.getForm().createTextField('code');
  tf.setText('XYZ');
  tf.addToPage(p2, { x: 45, y: 360, width: 160, height: 24 });
  // pdf-lib's addToPage writes an appearance; delete the widget /AP entry to
  // simulate a form saved by a producer that left no saved appearance.
  for (const ref of p2.node.Annots()?.asArray() ?? []) {
    const d = noAp.context.lookupMaybe(ref, PDFDict);
    if (d?.get(PDFName.of('Subtype'))?.toString() === '/Widget') d.delete(PDFName.of('AP'));
  }
  const noApBytes = await noAp.save();
  const reload = await PDFDocument.load(noApBytes, { updateMetadata: false, throwOnInvalidObject: true });
  // Processor loads then flattens in memory with no save in between, so remove
  // /AP on the reloaded widget to simulate a producer file with no saved appearance.
  for (const ref of reload.getPage(0).node.Annots()?.asArray() ?? []) {
    const d = reload.context.lookupMaybe(ref, PDFDict);
    if (d?.get(PDFName.of('Subtype'))?.toString() === '/Widget') d.delete(PDFName.of('AP'));
  }
  try {
    reload.getForm().flatten({ updateFieldAppearances: false });
    console.log('FAILURE no-appearance: flatten({updateFieldAppearances:false}) unexpectedly succeeded');
  } catch (e) {
    console.log('FAILURE no-appearance: flatten threw:', e.message, '-> processor catch maps to "Some form entries have no saved appearance..."');
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
