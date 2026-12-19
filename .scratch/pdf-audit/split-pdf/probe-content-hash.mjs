// Probe page content-stream hashes survive page copying.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { PDFDocument, PDFArray, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

const hashPage = (doc, index) => {
  const page = doc.getPage(index);
  const hash = createHash('sha1');
  const push = (obj) => {
    if (!obj) return;
    if (obj instanceof PDFArray) { for (const ref of obj.asArray()) push(doc.context.lookup(ref)); return; }
    const bytes = obj instanceof PDFRawStream ? decodePDFRawStream(obj).decode() : obj.getContents();
    hash.update(Buffer.from(bytes));
  };
  push(page.node.Contents());
  return hash.digest('hex');
};

for (const name of ['scanned.pdf', 'blank-mixed.pdf', 'twelve-pages.pdf', 'images.pdf']) {
  const bytes = fs.readFileSync(`.scratch/pdf-edge-corpus/files/${name}`);
  const src = await PDFDocument.load(bytes, { updateMetadata: false });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, src.getPageIndices());
  for (const p of copied) out.addPage(p);
  const srcHashes = src.getPageIndices().map((i) => hashPage(src, i));
  const outHashes = out.getPageIndices().map((i) => hashPage(out, i));
  console.log(name, JSON.stringify(srcHashes) === JSON.stringify(outHashes) ? 'MATCH' : 'DIFF', srcHashes, outHashes);
}
