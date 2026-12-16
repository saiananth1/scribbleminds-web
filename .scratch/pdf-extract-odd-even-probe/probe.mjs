// Probe for pdf-extract-odd-even: replicates the processor branch in
// src/tools/suite/pdf-workbench-suite.ts (lines 157-174) exactly:
//   load {ignoreEncryption:true, updateMetadata:false}; catch -> Could not read "<name>" as an unlocked PDF.
//   picked = parity==='even' ? indices.filter(i=>(i+1)%2===0) : indices.filter(i=>(i+1)%2===1);
//   if (!picked.length) throw 'No pages matched that selection.'
//   outDoc = PDFDocument.create(); for (page of await outDoc.copyPages(doc, picked)) outDoc.addPage(page);
//   out = await outDoc.save(); filename `${stem}-extract-odd-even.pdf`; meta `Exported N page(s).`
// Same pdf-lib version (1.17.1, repo dependency) as the browser bundle = strong equivalence.
import { PDFDocument, StandardFonts, rgb, PDFName, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/examples/pdf-extract-odd-even');
const fail = (msg) => { throw new Error(`PROBE FAIL: ${msg}`); };
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${msg}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); };

// ----- deterministic 5-page input -------------------------------------------
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const fixed = new Date('2020-01-02T03:04:05.000Z');
doc.setTitle('Odd even fixture');
doc.setAuthor('Probe Author');
doc.setSubject('Five page fixture');
doc.setKeywords(['odd-even', 'fixture']);
doc.setCreator('pdf-extract-odd-even-probe');
doc.setProducer('pdf-extract-odd-even-probe');
doc.setCreationDate(fixed);
doc.setModificationDate(fixed);

const sizes = [[612, 792], [420, 595], [842, 595], [595, 842], [612, 612]];
const texts = ['Alpha page one', 'Bravo page two', 'Charlie page three', 'Delta page four', 'Echo page five'];
const pages = sizes.map(([w, h], i) => {
  const p = doc.addPage([w, h]);
  p.drawText(texts[i], { x: 48, y: h - 72, size: 14, font, color: rgb(0.1, 0.12, 0.16) });
  return p;
});
pages[1].setRotation(degrees(90));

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
// Page 1 (kept by odd, dropped by even): URI link + internal link to page 2 (even).
addAnnot(pages[0], {
  Type: 'Annot', Subtype: 'Link', Rect: [48, 720, 300, 744], Border: [0, 0, 0],
  A: { S: 'URI', URI: 'https://example.org/alpha' }, P: pages[0].ref,
});
addAnnot(pages[0], {
  Type: 'Annot', Subtype: 'Link', Rect: [48, 680, 300, 704], Border: [0, 0, 0],
  Dest: [pages[1].ref, PDFName.of('Fit')], P: pages[0].ref,
});
// Page 2 (kept by even): text note.
addAnnot(pages[1], {
  Type: 'Annot', Subtype: 'Text', Rect: [300, 500, 324, 524],
  Contents: 'Probe note on page two', Open: false, P: pages[1].ref,
});
// Page 3 (kept by odd): form text field.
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
console.log('input pages:', inputDoc.getPageCount(), 'bytes:', inputBytes.length, 'rotation p2:', inputDoc.getPage(1).getRotation().angle, 'formNote:', formNote);

// ----- processor replica ------------------------------------------------------
async function loadPdfDocBytes(bytes, name) {
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new Error(`Could not read "${name}" as an unlocked PDF.`);
  }
}
async function extractBytes(bytes, name, parity) {
  const src = await loadPdfDocBytes(bytes, name);
  const stem = name.replace(/\.pdf$/i, '') || 'document';
  const indices = src.getPageIndices();
  const picked = parity === 'even'
    ? indices.filter((i) => (i + 1) % 2 === 0)
    : indices.filter((i) => (i + 1) % 2 === 1);
  if (!picked.length) throw new Error('No pages matched that selection.');
  const outDoc = await PDFDocument.create();
  for (const page of await outDoc.copyPages(src, picked)) outDoc.addPage(page);
  const out = await outDoc.save();
  return {
    meta: `Exported ${outDoc.getPageCount()} page(s).`,
    filename: `${stem}-${'pdf-extract-odd-even'.replace('pdf-', '')}.pdf`,
    bytes: out,
    picked,
  };
}

async function pdfjsTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.filter((it) => 'str' in it).map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally { await task.destroy(); }
}

function sizesOf(bytesDoc) {
  return bytesDoc.getPages().map((p) => { const s = p.getSize(); return [s.width, s.height]; });
}
function annotInfo(outDoc, pageIndex) {
  const page = outDoc.getPage(pageIndex);
  const arr = page.node.lookup(PDFName.of('Annots'));
  if (!arr || typeof arr.size !== 'function') return [];
  const infos = [];
  const pageRefs = outDoc.getPages().map((p) => p.ref.toString());
  for (let i = 0; i < arr.size(); i += 1) {
    const dict = arr.lookup(i);
    if (!dict) { infos.push({ raw: String(arr.get(i)) }); continue; }
    const subtype = dict.get(PDFName.of('Subtype'))?.toString();
    const a = dict.lookup(PDFName.of('A'));
    const dest = dict.lookup(PDFName.of('Dest'));
    let destInfo = null;
    if (dest && typeof dest.get === 'function') {
      const target = dest.get(0);
      destInfo = { target: target?.toString(), targetIsOutputPage: pageRefs.includes(target?.toString()) };
    }
    infos.push({
      subtype,
      uri: a?.lookup?.(PDFName.of('URI'))?.decodeText?.() ?? a?.get?.(PDFName.of('URI'))?.toString(),
      contents: dict.get(PDFName.of('Contents'))?.decodeText?.(),
      dest: destInfo,
    });
  }
  return infos;
}

// ----- main: odd and even from the 5-page input -------------------------------
const oddResult = await extractBytes(inputBytes, 'notes-input.pdf', 'odd');
const evenResult = await extractBytes(inputBytes, 'notes-input.pdf', 'even');
eq(oddResult.picked, [0, 2, 4], 'odd picked indices are 1-based pages 1,3,5');
eq(evenResult.picked, [1, 3], 'even picked indices are 1-based pages 2,4');
console.log('odd ->', oddResult.filename, oddResult.meta, 'bytes:', oddResult.bytes.length, 'picked:', oddResult.picked);
console.log('even ->', evenResult.filename, evenResult.meta, 'bytes:', evenResult.bytes.length, 'picked:', evenResult.picked);

const oddDoc = await PDFDocument.load(oddResult.bytes);
const evenDoc = await PDFDocument.load(evenResult.bytes);
eq(oddDoc.getPageCount(), 3, 'odd page count is 3');
eq(evenDoc.getPageCount(), 2, 'even page count is 2');
eq(sizesOf(oddDoc), [[612, 792], [842, 595], [612, 612]], 'odd sizes preserved in order');
eq(sizesOf(evenDoc), [[420, 595], [595, 842]], 'even sizes preserved in order');
eq(oddDoc.getPages().map((p) => p.getRotation().angle), [0, 0, 0], 'odd rotations');
eq(evenDoc.getPages().map((p) => p.getRotation().angle), [90, 0], 'even rotations (p2 turned page stays turned)');
console.log('odd sizes:', JSON.stringify(sizesOf(oddDoc)));
console.log('even sizes:', JSON.stringify(sizesOf(evenDoc)));

eq(await pdfjsTexts(oddResult.bytes), [texts[0], texts[2], texts[4]], 'odd pdfjs texts are pages 1,3,5');
eq(await pdfjsTexts(evenResult.bytes), [texts[1], texts[3]], 'even pdfjs texts are pages 2,4');
console.log('odd pdfjs texts:', await pdfjsTexts(oddResult.bytes));
console.log('even pdfjs texts:', await pdfjsTexts(evenResult.bytes));

// Metadata, annotations, form of the fresh outputs.
for (const [label, d] of [['odd', oddDoc], ['even', evenDoc]]) {
  console.log(label, 'metadata:', {
    title: d.getTitle(), author: d.getAuthor(), subject: d.getSubject(), keywords: d.getKeywords(),
    creator: d.getCreator(), producer: d.getProducer(), isEncrypted: d.isEncrypted,
    hasAcroForm: !!d.catalog.lookup(PDFName.of('AcroForm')),
  });
  eq(d.getTitle(), undefined, `${label} title blank`);
  eq(d.getAuthor(), undefined, `${label} author blank`);
  eq(d.getProducer(), 'pdf-lib (https://github.com/Hopding/pdf-lib)', `${label} producer is pdf-lib`);
}
console.log('odd annots p1(out):', JSON.stringify(annotInfo(oddDoc, 0)));
console.log('odd annots p2(out, source p3):', JSON.stringify(annotInfo(oddDoc, 1)));
console.log('even annots p1(out, source p2):', JSON.stringify(annotInfo(evenDoc, 0)));
console.log('odd form fields:', oddDoc.getForm().getFields().map((f) => f.getName()));
console.log('even form fields:', evenDoc.getForm().getFields().map((f) => f.getName()));
// Odd keeps source page 1, so its URI link should survive; its internal link
// pointed at source page 2, which the odd output drops.
const oddAnnots = annotInfo(oddDoc, 0);
if (!oddAnnots.some((a) => a.uri === 'https://example.org/alpha')) fail('odd output should keep URI link from page 1');
const oddInternal = oddAnnots.find((a) => a.dest);
if (!oddInternal) fail('odd output should carry the internal link copied from page 1');
eq(oddInternal.dest.targetIsOutputPage, false, 'odd internal link destination is not an odd-output page (source page 2 dropped)');
const evenAnnots = annotInfo(evenDoc, 0);
if (!evenAnnots.some((a) => a.contents === 'Probe note on page two')) fail('even output should keep text note from page 2');

// ----- naming -----------------------------------------------------------------
for (const name of ['notes-input.pdf', 'my.notes.PDF', '.pdf', 'notes']) {
  const r = await extractBytes(inputBytes, name, 'odd');
  console.log(`name ${JSON.stringify(name)} -> ${r.filename} (${r.meta})`);
}
eq((await extractBytes(inputBytes, 'my.notes.PDF', 'odd')).filename, 'my.notes-extract-odd-even.pdf', 'dotted-name rule');
eq((await extractBytes(inputBytes, '.pdf', 'odd')).filename, 'document-extract-odd-even.pdf', 'bare .pdf rule');

// ----- single-page edge ---------------------------------------------------------
const single = await PDFDocument.create();
const sFont = await single.embedFont(StandardFonts.Helvetica);
const sp = single.addPage([612, 792]);
sp.drawText('Alpha page one', { x: 48, y: 720, size: 14, font: sFont, color: rgb(0.1, 0.12, 0.16) });
const singleBytes = await single.save();
console.log('single-page input bytes:', singleBytes.length);
const singleOdd = await extractBytes(singleBytes, 'one.pdf', 'odd');
eq(singleOdd.meta, 'Exported 1 page(s).', 'single-page odd meta');
eq(singleOdd.filename, 'one-extract-odd-even.pdf', 'single-page odd filename');
eq(await pdfjsTexts(singleOdd.bytes), ['Alpha page one'], 'single-page odd keeps page 1');
let singleEvenMsg = null;
try { await extractBytes(singleBytes, 'one.pdf', 'even'); } catch (e) { singleEvenMsg = e.message; }
console.log('single-page even error:', singleEvenMsg);
eq(singleEvenMsg, 'No pages matched that selection.', 'single-page even zero-match refusal');
// Any non-'even' parity value takes the odd branch in the processor.
const otherParity = await extractBytes(inputBytes, 'notes-input.pdf', 'something-else');
eq(otherParity.picked, [0, 2, 4], 'non-even parity value falls through to odd branch');
console.log('non-even parity value -> picked:', otherParity.picked);

// ----- zero-page + corrupt ------------------------------------------------------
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
for (const parity of ['odd', 'even']) {
  let msg = null;
  try { await extractBytes(zeroBytes, 'zero.pdf', parity); } catch (e) { msg = e.message; }
  console.log(`zero-page ${parity} error:`, msg);
  eq(msg, 'No pages matched that selection.', `zero-page ${parity} refusal`);
}
let corruptMsg = null;
try { await extractBytes(Buffer.from('not a pdf'), 'notes.pdf', 'odd'); } catch (e) { corruptMsg = e.message; }
console.log('corrupt error:', corruptMsg);
eq(corruptMsg, 'Could not read "notes.pdf" as an unlocked PDF.', 'corrupt refusal');
// No-file guard is in the processor before load (files[0] missing).
console.log('no-file guard (code): Choose an unlocked PDF file first.');

// ----- write fixtures -----------------------------------------------------------
await mkdir(FIXTURE_DIR, { recursive: true });
await writeFile(path.join(FIXTURE_DIR, 'notes-input.pdf'), inputBytes);
await writeFile(path.join(FIXTURE_DIR, 'notes-odd-output.pdf'), oddResult.bytes);
await writeFile(path.join(FIXTURE_DIR, 'notes-even-output.pdf'), evenResult.bytes);
console.log('fixtures written to', FIXTURE_DIR);
console.log('PROBE OK');
