// Probe for pdf-duplicate: replicates the processor branch in
// src/tools/suite/pdf-workbench-suite.ts (lines 157-174) exactly:
//   load {ignoreEncryption:true, updateMetadata:false}; catch -> Could not read "<name>" as an unlocked PDF.
//   picked = indices.flatMap(i => [i, i]); if (!picked.length) throw 'No pages matched that selection.'
//   outDoc = PDFDocument.create(); for (page of await outDoc.copyPages(doc, picked)) outDoc.addPage(page);
//   out = await outDoc.save(); filename `${stem}-duplicate.pdf`; meta `Exported N page(s).`
// Same pdf-lib version (1.17.1, repo devDep) as the browser bundle = strong equivalence.
import { PDFDocument, StandardFonts, rgb, PDFName, PDFNumber, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/examples/pdf-duplicate');
const fail = (msg) => { throw new Error(`PROBE FAIL: ${msg}`); };
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${msg}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

// ----- deterministic 3-page input -------------------------------------------
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const fixed = new Date('2020-01-02T03:04:05.000Z');
doc.setTitle('Duplication fixture');
doc.setAuthor('Probe Author');
doc.setSubject('Three page fixture');
doc.setKeywords(['duplicate', 'fixture']);
doc.setCreator('pdf-duplicate-probe');
doc.setProducer('pdf-duplicate-probe');
doc.setCreationDate(fixed);
doc.setModificationDate(fixed);

const sizes = [[612, 792], [420, 595], [842, 595]];
const texts = ['Alpha page one', 'Bravo page two', 'Charlie page three'];
const pages = sizes.map(([w, h], i) => {
  const p = doc.addPage([w, h]);
  p.drawText(texts[i], { x: 48, y: h - 72, size: 14, font, color: rgb(0.1, 0.12, 0.16) });
  return p;
});
pages[1].setRotation(degrees(90));

// URI link + internal link on page 1 -> page 2
function addAnnot(page, dict) {
  const ref = doc.context.register(doc.context.obj(dict));
  const annots = page.node.lookup(PDFName.of('Annots'));
  if (annots && typeof annots.asArray === 'function') {
    annots.push(ref);
  } else {
    page.node.set(PDFName.of('Annots'), doc.context.obj([ref]));
  }
  return ref;
}
addAnnot(pages[0], {
  Type: 'Annot', Subtype: 'Link', Rect: [48, 720, 300, 744], Border: [0, 0, 0],
  A: { S: 'URI', URI: 'https://example.org/alpha' }, P: pages[0].ref,
});
addAnnot(pages[0], {
  Type: 'Annot', Subtype: 'Link', Rect: [48, 680, 300, 704], Border: [0, 0, 0],
  Dest: [pages[1].ref, PDFName.of('Fit')], P: pages[0].ref,
});
addAnnot(pages[1], {
  Type: 'Annot', Subtype: 'Text', Rect: [300, 500, 324, 524],
  Contents: 'Probe note on page two', Open: false, P: pages[1].ref,
});

// Form text field on page 3
let formNote = 'created';
try {
  const field = doc.getForm().createTextField('probeName');
  field.addToPage(pages[2], { x: 48, y: 400, width: 200, height: 24 });
  field.setText('Probe value');
} catch (err) {
  formNote = `form construction failed: ${err.message}`;
}

const inputBytes = await doc.save();
const inputDoc = await PDFDocument.load(inputBytes);
const inputFields = inputDoc.getForm().getFields().map((f) => f.getName());
console.log('input pages:', inputDoc.getPageCount(), 'bytes:', inputBytes.length, 'rotation p2:', inputDoc.getPage(1).getRotation().angle, 'formNote:', formNote, 'inputFields:', inputFields);

// ----- processor replica ------------------------------------------------------
async function loadPdfDocBytes(bytes, name) {
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new Error(`Could not read "${name}" as an unlocked PDF.`);
  }
}
async function duplicateBytes(bytes, name) {
  const src = await loadPdfDocBytes(bytes, name);
  const stem = name.replace(/\.pdf$/i, '') || 'document';
  const picked = src.getPageIndices().flatMap((i) => [i, i]);
  if (!picked.length) throw new Error('No pages matched that selection.');
  const outDoc = await PDFDocument.create();
  for (const page of await outDoc.copyPages(src, picked)) outDoc.addPage(page);
  const out = await outDoc.save();
  return {
    meta: `Exported ${outDoc.getPageCount()} page(s).`,
    filename: `${stem}-${'pdf-duplicate'.replace('pdf-', '')}.pdf`,
    bytes: out,
    outDoc,
  };
}

// ----- main duplicate ---------------------------------------------------------
const result = await duplicateBytes(inputBytes, 'notes-duplicate-input.pdf');
const out = result.bytes;
const outDoc = await PDFDocument.load(out);
eq(outDoc.getPageCount(), 6, 'page count doubled');
const outSizes = outDoc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; });
eq(outSizes, [[612, 792], [612, 792], [420, 595], [420, 595], [842, 595], [842, 595]], 'per-page sizes preserved, interleaved');
eq(outDoc.getPages().map((p) => p.getRotation().angle), [0, 0, 90, 90, 0, 0], 'rotations preserved');
console.log('output bytes:', out.length, 'meta:', result.meta, 'filename:', result.filename);
console.log('sizes:', JSON.stringify(outSizes));

// twins: separate page objects, shared contents/resources?
const pageRefs = outDoc.getPages().map((p) => p.ref.toString());
const contentsRefs = outDoc.getPages().map((p) => p.node.get(PDFName.of('Contents'))?.toString());
const resourcesRefs = outDoc.getPages().map((p) => p.node.get(PDFName.of('Resources'))?.toString());
console.log('pageRefs:', pageRefs);
console.log('contentsRefs:', contentsRefs);
console.log('resourcesRefs:', resourcesRefs);
eq(new Set(pageRefs).size, 6, 'six distinct page objects');
for (let i = 0; i < 3; i += 1) {
  if (contentsRefs[2 * i] !== contentsRefs[2 * i + 1]) console.log(`twin ${i + 1}: contents NOT shared (${contentsRefs[2 * i]} vs ${contentsRefs[2 * i + 1]})`);
  else console.log(`twin ${i + 1}: contents ref shared: ${contentsRefs[2 * i]}`);
}

// metadata of fresh output
const meta = {
  title: outDoc.getTitle(), author: outDoc.getAuthor(), subject: outDoc.getSubject(),
  keywords: outDoc.getKeywords(), creator: outDoc.getCreator(), producer: outDoc.getProducer(),
  creation: outDoc.getCreationDate()?.toISOString(), modification: outDoc.getModificationDate()?.toISOString(),
  isEncrypted: outDoc.isEncrypted,
};
console.log('output metadata:', meta);

// annotations per output page
function annotInfo(page) {
  const arr = page.node.lookup(PDFName.of('Annots'));
  if (!arr || typeof arr.size !== 'function') return [];
  const infos = [];
  for (let i = 0; i < arr.size(); i += 1) {
    const ref = arr.get(i);
    const dict = arr.lookup(i);
    if (!dict) { infos.push({ raw: String(ref) }); continue; }
    const subtype = dict.get(PDFName.of('Subtype'))?.toString();
    const a = dict.lookup(PDFName.of('A'));
    const dest = dict.lookup(PDFName.of('Dest'));
    let destInfo = null;
    if (dest && typeof dest.get === 'function') {
      const target = dest.get ? dest.get(0) : null;
      destInfo = { target: target?.toString(), targetIsOutputPage: pageRefs.includes(target?.toString()) };
    }
    const pRef = dict.get(PDFName.of('P'))?.toString();
    infos.push({
      ref: ref.toString(), subtype,
      uri: a?.lookup?.(PDFName.of('URI'))?.decodeText?.() ?? a?.get?.(PDFName.of('URI'))?.toString(),
      contents: dict.get(PDFName.of('Contents'))?.decodeText?.(),
      dest: destInfo, p: pRef, pIsThisPage: pRef === page.ref.toString(), pIsOutputPage: pageRefs.includes(pRef),
      hasAppearance: !!dict.get(PDFName.of('AP')),
    });
  }
  return infos;
}
const annotsPerPage = outDoc.getPages().map(annotInfo);
console.log('annots per page:', JSON.stringify(annotsPerPage, null, 1));
console.log('output catalog AcroForm present (fresh load, before getForm):', !!outDoc.catalog.lookup(PDFName.of('AcroForm')));
const outFields = outDoc.getForm().getFields().map((f) => f.getName());
console.log('output form fields (getForm):', outFields);
console.log('input annots p1:', annotInfo(inputDoc.getPage(0)).length, 'p2:', annotInfo(inputDoc.getPage(1)).length, 'p3:', annotInfo(inputDoc.getPage(2)).length);

// ----- pdfjs text order -------------------------------------------------------
async function pdfjsTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.filter((it) => 'str' in it).map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim());
      const vp = page.getViewport({ scale: 1 });
      pages[pages.length - 1] += ` @${Math.round(vp.width)}x${Math.round(vp.height)}`;
    }
    return pages;
  } finally { await task.destroy(); }
}
const outTexts = await pdfjsTexts(out);
console.log('pdfjs output texts:', outTexts);
eq(outTexts.map((t) => t.split(' @')[0]), [texts[0], texts[0], texts[1], texts[1], texts[2], texts[2]], 'pdfjs text order doubled');

// ----- naming -----------------------------------------------------------------
for (const name of ['notes.pdf', 'my.notes.PDF', '.pdf', 'notes', 'a b.report.pdf']) {
  const r = await duplicateBytes(inputBytes, name);
  console.log(`name ${JSON.stringify(name)} -> ${r.filename} (${r.meta})`);
}

// ----- empty + corrupt ----------------------------------------------------------
// pdf-lib save() of a 0-page document writes one default blank A4 page, so that
// file loads back as 1 page and duplicates normally (verified below).
const emptyDoc = await PDFDocument.create();
const emptyBytes = await emptyDoc.save();
console.log('pdf-lib empty-save bytes:', emptyBytes.length);
const emptyViaLib = await duplicateBytes(emptyBytes, 'empty.pdf');
const emptyOutDoc = await PDFDocument.load(emptyViaLib.bytes);
const emptySize = emptyOutDoc.getPage(0).getSize();
console.log('pdf-lib empty-save duplicate ->', emptyViaLib.filename, emptyViaLib.meta,
  'first page size:', [emptySize.width, emptySize.height], 'pages:', emptyOutDoc.getPageCount());

// Hand-crafted true 0-page PDF (Kids [], Count 0) to reach the processor guard.
function minimalZeroPagePdf() {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [] /Count 0 >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const zeroBytes = minimalZeroPagePdf();
const zeroLoaded = await loadPdfDocBytes(zeroBytes, 'zero.pdf');
console.log('hand-crafted zero-page PDF loaded count:', zeroLoaded.getPageCount());
let emptyMsg = null;
try { await duplicateBytes(zeroBytes, 'zero.pdf'); } catch (e) { emptyMsg = e.message; }
console.log('zero-page error:', emptyMsg);
eq(emptyMsg, 'No pages matched that selection.', 'zero-page refusal');

let corruptMsg = null;
try { await duplicateBytes(Buffer.from('not a pdf'), 'notes.pdf'); } catch (e) { corruptMsg = e.message; }
console.log('corrupt error:', corruptMsg);
eq(corruptMsg, 'Could not read "notes.pdf" as an unlocked PDF.', 'corrupt refusal');

// ----- write fixtures -----------------------------------------------------------
await mkdir(FIXTURE_DIR, { recursive: true });
await writeFile(path.join(FIXTURE_DIR, 'notes-input.pdf'), inputBytes);
await writeFile(path.join(FIXTURE_DIR, 'notes-duplicate-output.pdf'), out);
console.log('fixtures written to', FIXTURE_DIR);
console.log('PROBE OK');
