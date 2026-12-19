import fs from 'node:fs';
import { PDFDocument } from '/Users/sai/Documents/Scribbleminds/node_modules/pdf-lib/cjs/index.js';
const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const out = await PDFDocument.create();
for (const name of ['images.pdf', 'tables.pdf']) {
  const src = await PDFDocument.load(fs.readFileSync(`${dir}/${name}`));
  for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
}
const landscape = out.addPage([792, 612]);
landscape.drawText('Landscape page', { x: 40, y: 300 });
const rotated = out.addPage([612, 792]);
rotated.setRotation({ type: 'degrees', angle: 90 });
fs.writeFileSync('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/multi-feature.pdf', await out.save());
console.log('multi-feature pages:', out.getPageCount());
