// Probe for pdf-to-text landing: mirrors extractPdfTextPages + the pdf-to-text
// branch in src/tools/suite/pdf-workbench-suite.ts EXACTLY:
//   content.items.map(item => ('str' in item ? item.str : '')).join(' ')
//     .replace(/\s+/g, ' ').trim()                                    per page
//   full = pages.map((t,i) => `--- Page ${i+1} ---\n${t}`).join('\n\n')
//   meta = `Extracted ${words} words from ${pages.length} page(s).`
// Browser passes cMapUrl/iccUrl/standardFontDataUrl/wasmUrl + workerSrc and
// disableWorkerRendering; Node legacy build needs none for pdf-lib standard
// fonts — same getTextContent items are expected (verified below by raw dump).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---- deterministic fixture: 3 pages --------------------------------------
// p1: two stacked lines + one line split into two adjacent fragments
// p2: two columns DRAWN interleaved (L1,R1,L2,R2)
// p3: no text at all (filled rect only) — scanned-page analogue
async function buildFixture() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([612, 792]);
  p1.drawText('Alpha first line', { x: 48, y: 720, size: 12, font });
  p1.drawText('Alpha second line', { x: 48, y: 696, size: 12, font });
  const helW = font.widthOfTextAtSize('Hel', 12);
  p1.drawText('Hel', { x: 48, y: 660, size: 12, font });
  p1.drawText('lo frag', { x: 48 + helW + 1, y: 660, size: 12, font });
  const p2 = doc.addPage([612, 792]);
  p2.drawText('Left column one', { x: 48, y: 720, size: 12, font });
  p2.drawText('Right column one', { x: 320, y: 720, size: 12, font });
  p2.drawText('Left column two', { x: 48, y: 696, size: 12, font });
  p2.drawText('Right column two', { x: 320, y: 696, size: 12, font });
  const p3 = doc.addPage([612, 792]);
  p3.drawRectangle({ x: 48, y: 600, width: 200, height: 80, color: rgb(0.8, 0.8, 0.8) });
  return doc.save();
}

// ---- SAME extraction calls as the processor -------------------------------
async function extractPages(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages = [];
    const raw = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      raw.push(content.items.map((it) => ('str' in it
        ? { str: it.str, hasEOL: it.hasEOL, x: it.transform?.[4], y: it.transform?.[5] }
        : { marked: true })));
      pages.push(content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim());
    }
    return { numPages: doc.numPages, pages, raw };
  } finally {
    await task.destroy();
  }
}

function fullAndMeta(pages) {
  const full = pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
  const words = pages.join(' ').trim().split(/\s+/).filter(Boolean).length;
  return { full, meta: `Extracted ${words.toLocaleString('en-US')} words from ${pages.length} page(s).`, words };
}

const fixture = await buildFixture();
await writeFile(path.join(here, 'notes.pdf'), fixture);
console.log(`fixture bytes=${fixture.length}`);
const res = await extractPages(fixture);
console.log(`numPages=${res.numPages}`);
res.raw.forEach((items, i) => console.log(`raw page ${i + 1}: ${JSON.stringify(items)}`));
const { full, meta } = fullAndMeta(res.pages);
console.log(`pages=${JSON.stringify(res.pages)}`);
console.log(`meta=${JSON.stringify(meta)}`);
console.log('--- full (JSON) ---');
console.log(JSON.stringify(full));
console.log('--- full (rendered) ---');
console.log(full);
console.log('--- end ---');
await writeFile(path.join(here, 'expected-full.txt'), full);

// ---- bad bytes / empty -----------------------------------------------------
for (const [label, bytes] of [['bad-bytes', Buffer.from('not a pdf')], ['empty', Buffer.alloc(0)]]) {
  try {
    const r = await extractPages(bytes);
    console.log(`${label}: OK numPages=${r.numPages} pages=${JSON.stringify(r.pages)}`);
  } catch (e) {
    console.log(`${label}: ERROR name=${e.name} message=${JSON.stringify(e.message)}`);
  }
}

// ---- zero-page hand-crafted PDF (same construction as pdf-duplicate spec) --
function zeroPagePdf() {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [] /Count 0 >>'];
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
try {
  const r = await extractPages(zeroPagePdf());
  const fm = fullAndMeta(r.pages);
  console.log(`zero-page: OK numPages=${r.numPages} pages=${JSON.stringify(r.pages)} full=${JSON.stringify(fm.full)} meta=${JSON.stringify(fm.meta)}`);
} catch (e) {
  console.log(`zero-page: ERROR name=${e.name} message=${JSON.stringify(e.message)}`);
}

// ---- encrypted fixture (copied bytes from tests/fixtures/protected.pdf) ----
const protectedBytes = await readFile(path.join(here, '..', '..', 'tests', 'fixtures', 'protected.pdf'));
await writeFile(path.join(here, 'protected.pdf'), protectedBytes);
console.log(`protected bytes=${protectedBytes.length}`);
try {
  const r = await extractPages(protectedBytes);
  console.log(`protected: OK numPages=${r.numPages} pages=${JSON.stringify(r.pages)}`);
} catch (e) {
  console.log(`protected: ERROR name=${e.name} message=${JSON.stringify(e.message)}`);
}
