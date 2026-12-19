import { PDFDocument, PDFName } from 'pdf-lib';
import fs from 'node:fs';
for (const name of ['attachment.pdf','simple-3p.pdf','protected.pdf']) {
  const bytes = fs.readFileSync(`.scratch/pdf-edge-corpus/files/${name}`);
  const raw = new TextDecoder('latin1').decode(bytes);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  let att = 0;
  try {
    const names = doc.catalog.lookup(PDFName.of('Names'));
    const emb = names?.lookup(PDFName.of('EmbeddedFiles'));
    const arr = emb?.lookup(PDFName.of('Names'));
    if (arr) att = Math.floor(arr.size() / 2);
  } catch (e) { console.log('att err', e.message); }
  console.log(`--- ${name}: pages=${doc.getPageCount()} encrypted=${doc.isEncrypted} attachments=${att} title=${doc.getTitle()||''}`);
  console.log('has /BaseFont literal:', /\/BaseFont/.test(raw));
  console.log('ObjStm:', /\/ObjStm/.test(raw));
  console.log('raw basefont matches:', [...new Set(raw.match(/\/BaseFont\s*\/([^\s/<>\[\]]+)/g) ?? [])]);
  // search decompressed? list catalog entries
  console.log('catalog keys:', doc.catalog.entries().map(([k])=>k.toString()));
}
