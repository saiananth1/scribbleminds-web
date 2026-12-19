import fs from 'node:fs';
import { PDFDocument, decodePDFRawStream, PDFArray } from 'pdf-lib';

const doc = await PDFDocument.load(fs.readFileSync('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf/simple-3p-edited.pdf'));
console.log('pages', doc.getPageCount());
function pageContent(doc, index) {
  const page = doc.getPage(index);
  const contents = page.node.Contents();
  const chunks = [];
  const visit = (ref) => {
    const obj = doc.context.lookup(ref);
    if (obj instanceof PDFArray) { for (let i = 0; i < obj.size(); i++) visit(obj.get(i)); }
    else if (obj) chunks.push(Buffer.from(decodePDFRawStream(obj).decode()));
  };
  if (contents) visit(contents);
  return Buffer.concat(chunks).toString('latin1');
}
for (let i = 0; i < doc.getPageCount(); i++) {
  const c = pageContent(doc, i);
  console.log(`\n===== page ${i + 1} (${c.length} bytes) =====`);
  console.log(c.slice(-700));
}
