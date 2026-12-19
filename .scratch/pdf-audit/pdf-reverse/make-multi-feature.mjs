import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-reverse/fixtures/multi-feature.pdf';
const out = await PDFDocument.create();
for (const [name, indices] of [['images.pdf', [0, 1]], ['tables.pdf', [0, 1]], ['rotated.pdf', [1, 3]], ['acroform.pdf', [0]]]) {
  const src = await PDFDocument.load(await readFile(path.join(CORPUS, name)), { ignoreEncryption: true });
  const pages = await out.copyPages(src, indices);
  for (const p of pages) out.addPage(p);
}
await writeFile(OUT, await out.save());
console.log('wrote', OUT, out.getPageCount(), 'pages');
