// Mirror of the processor save logic in src/tools/pdf/annotate-content.ts
// (applyAnnotations): same pdf-lib page-content drawing calls, same colours/
// opacities/sizes, same output name rule `<stem>-annotated.pdf` (pdfStem in
// pdf-files.ts). The processor itself is TypeScript/browser File-based, so
// this probe replays its exact drawing calls in Node instead of importing it.
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(here, '../../tests/fixtures/examples/pdf-annotator');
await mkdir(fixtures, { recursive: true });

// --- input fixture: same 2-page / 595x842 construction as tests/pdf-annotator.spec.ts twoPagePdf()
const input = await PDFDocument.create();
input.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
input.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
const inputBytes = await input.save();
await writeFile(path.join(fixtures, 'report.pdf'), inputBytes);

// --- annotated output: replay annotate-content draw* calls.
// visibleBox(page) for an unrotated 595x842 page with no crop offset == media box {x:0,y:0,width:595,height:842}.
// 1) highlight (yellow rgb(1,0.9,0.35), opacity 0.45): left .15 top .10 width .40 height .035
// 2) ink (red rgb(213/255,31/255,49/255), size 2, opacity .9): points along a diagonal
// 3) note "Check this figure": fill rgb(1,.98,.8), border black (yellow->black rule), 1.5pt, Helvetica 11pt, pad 6
// 4) rect outline blue, ellipse filled red, arrow black (shape defaults 2.5pt border / 3pt arrow)
const pdf = await PDFDocument.load(inputBytes, { updateMetadata: false, throwOnInvalidObject: true });
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.getPage(0);
const box = { x: 0, y: 0, width: 595, height: 842 };
const inks = {
  yellow: rgb(1, 0.9, 0.35), black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255), red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
};
// highlight
page.drawRectangle({
  x: box.x + 0.15 * box.width, y: box.y + box.height - (0.10 + 0.035) * box.height,
  width: 0.40 * box.width, height: 0.035 * box.height,
  color: inks.yellow, opacity: 0.45, borderWidth: 0,
});
// ink
const pts = [[0.2, 0.3], [0.24, 0.32], [0.28, 0.34], [0.32, 0.36]].map(([x, y]) => ({
  x: box.x + x * box.width, y: box.y + box.height - y * box.height,
}));
for (let i = 1; i < pts.length; i++) page.drawLine({ start: pts[i - 1], end: pts[i], thickness: 2, color: inks.red, opacity: 0.9 });
for (const p of [pts[0], pts[pts.length - 1]]) page.drawCircle({ x: p.x, y: p.y, size: 1, color: inks.red, opacity: 0.9, borderWidth: 0 });
// note
{
  const text = 'Check this figure'; const size = 11; const pad = 6;
  const x = box.x + 0.6 * box.width; const widthPt = 0.3 * box.width;
  const lineHeight = size * 1.35; const heightPt = lineHeight + pad * 2;
  const topPt = box.y + box.height - 0.6 * box.height;
  page.drawRectangle({ x, y: topPt - heightPt, width: widthPt, height: heightPt, color: rgb(1, 0.98, 0.8), borderColor: inks.black, borderWidth: 1.5 });
  page.drawText(text, { x: x + pad, y: topPt - pad - size, size, font, color: inks.black });
}
// rect outline (blue), ellipse filled (red), arrow (black)
page.drawRectangle({ x: box.x + 0.1 * box.width, y: box.y + box.height - (0.72 + 0.15) * box.height, width: 0.35 * box.width, height: 0.15 * box.height, borderColor: inks.blue, borderWidth: 2.5 });
page.drawEllipse({ x: box.x + (0.55 + 0.175) * box.width, y: box.y + box.height - (0.8 + 0.075) * box.height, xScale: 0.175 * box.width, yScale: 0.075 * box.height, color: inks.red });
{
  const x = box.x + 0.2 * box.width, y = box.y + box.height - (0.85 + 0.04) * box.height;
  const w = 0.3 * box.width, h = 0.04 * box.height;
  const start = { x, y: y + h / 2 }; const end = { x: x + w, y: y + h / 2 };
  page.drawLine({ start, end, thickness: 3, color: inks.black });
  const head = Math.min(14, w / 3, 24);
  for (const side of [-1, 1]) {
    const angle = Math.atan2(0, w) + Math.PI + side * 0.45;
    page.drawLine({ start: end, end: { x: end.x + Math.cos(angle) * head, y: end.y + Math.sin(angle) * head }, thickness: 3, color: inks.black });
  }
}
const outBytes = await pdf.save();
await writeFile(path.join(fixtures, 'report-annotated.pdf'), outBytes);
await writeFile(path.join(here, 'annotated.pdf'), outBytes);

// --- inspect with pdf-lib + pdfjs (same reader the existing spec uses)
const check = await PDFDocument.load(outBytes);
const annots = [];
for (let i = 0; i < check.getPageCount(); i++) {
  const p = check.getPage(i);
  const a = p.node.lookup(p.node.get(check.context.flate ? 'Annots' : 'Annots'));
  annots.push(a ? String(a) : null);
}
const task = getDocument({ data: new Uint8Array(outBytes), useSystemFonts: true });
const doc = await task.promise;
const texts = [];
let opsPage1 = [];
for (let i = 1; i <= doc.numPages; i++) {
  const pg = await doc.getPage(i);
  const content = await pg.getTextContent();
  texts.push(content.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' | '));
  if (i === 1) {
    const ops = await pg.getOperatorList();
    const byCode = new Map(Object.entries(OPS).map(([n, c]) => [c, n]));
    opsPage1 = ops.fnArray.map((fn) => byCode.get(fn) ?? String(fn));
  }
}
const annotationsPage1 = await (await doc.getPage(1)).getAnnotations();
await task.destroy();
console.log(JSON.stringify({
  inputBytes: inputBytes.length,
  outputBytes: outBytes.length,
  pages: check.getPageCount(),
  annotsLookup: annots,
  pdfjsAnnotationsPage1: annotationsPage1.length,
  textPage1: texts[0],
  textPage2: texts[1],
  hasPaintImage: opsPage1.includes('paintImageXObject'),
  hasFill: opsPage1.includes('fill'), hasStroke: opsPage1.includes('stroke'),
  hasConstructPath: opsPage1.includes('constructPath'),
  outputName: 'report-annotated.pdf',
}, null, 2));
