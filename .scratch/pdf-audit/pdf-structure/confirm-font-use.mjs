import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import fs from 'node:fs';
const bytes = fs.readFileSync('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
for (const [i, page] of doc.getPages().entries()) {
  const res = page.node.lookup(PDFName.of('Resources'));
  const fontDict = res instanceof PDFDict ? res.lookup(PDFName.of('Font')) : undefined;
  const fontKeys = fontDict instanceof PDFDict ? fontDict.entries().map(([k]) => k.toString()) : [];
  const contents = page.node.Contents();
  let raw = '';
  if (contents) {
    const streams = contents.asArray ? contents.asArray() : [contents];
    for (const ref of streams) {
      const s = doc.context.lookup(ref);
      if (s && s.contents) raw += Buffer.from(s.contents).toString('latin1');
    }
  }
  const used = [...new Set(raw.match(/\/[A-Za-z0-9]+\s+[\d.]+\s+Tf/g) ?? [])];
  console.log(`page ${i + 1}: font resources=${JSON.stringify(fontKeys)} content Tf ops=${JSON.stringify(used)}`);
}
