import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const OUT = '.scratch/pdf-audit/pdf-n-up/ql';
fs.mkdirSync(OUT, { recursive: true });

async function extract(src, picks, name) {
  const doc = await PDFDocument.load(fs.readFileSync(src));
  const out = await PDFDocument.create();
  for (const i of picks) {
    const [p] = await out.copyPages(doc, [i]);
    out.addPage(p);
  }
  fs.writeFileSync(`${OUT}/${name}.pdf`, await out.save());
  console.log('wrote', name);
}
await extract('.scratch/pdf-edge-corpus/files/rotated.pdf', [1], 'source-p2-rotate90');
await extract('.scratch/pdf-edge-corpus/files/rotated.pdf', [3], 'source-p4-rotate270');
await extract('.scratch/pdf-audit/pdf-n-up/out/rotated-2up.pdf', [0], 'output-sheet1');
await extract('.scratch/pdf-audit/pdf-n-up/out/rotated-2up.pdf', [1], 'output-sheet2');
