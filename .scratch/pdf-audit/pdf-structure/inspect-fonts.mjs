import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import fs from 'node:fs';
for (const name of ['simple-3p.pdf','twelve-pages.pdf','tables.pdf']) {
  const bytes = fs.readFileSync(`.scratch/pdf-edge-corpus/files/${name}`);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const fonts = new Set();
  for (const page of doc.getPages()) {
    let res = page.node.lookup(PDFName.of('Resources'));
    if (!(res instanceof PDFDict)) continue;
    const f = res.lookup(PDFName.of('Font'));
    if (f instanceof PDFDict) {
      for (const [k, v] of f.entries()) {
        const d = doc.context.lookup(v);
        if (d instanceof PDFDict) fonts.add(`${k.toString()}=${d.lookup(PDFName.of('BaseFont'))?.toString()}`);
      }
    }
  }
  console.log(name, [...fonts]);
}
