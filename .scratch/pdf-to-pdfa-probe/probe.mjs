import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict, PDFStream, PDFArray } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Replicated from src/tools/office/pdfa-validate.ts hasUnembeddedPdfFonts (logic,
// so probe says same thing without TS import): font dict (except Type0/Type3)
// whose FontDescriptor lacks FontFile/2/3 counts as unembedded.
function hasUnembedded(doc) {
  const Type = PDFName.of('Type'), Sub = PDFName.of('Subtype'), Font = PDFName.of('Font');
  const Desc = PDFName.of('FontDescriptor');
  const progs = ['FontFile','FontFile2','FontFile3'].map(n=>PDFName.of(n));
  function find(o){
    if (o instanceof PDFStream) return find(o.dict);
    if (o instanceof PDFArray) return o.asArray().some(find);
    if (!(o instanceof PDFDict)) return false;
    if (o.get(Type)===Font && o.get(Sub)!==PDFName.of('Type0') && o.get(Sub)!==PDFName.of('Type3')){
      const d=o.lookupMaybe(Desc, PDFDict);
      return !d || !progs.some(k=>d.lookupMaybe(k, PDFStream));
    }
    return o.values().some(find);
  }
  return doc.context.enumerateIndirectObjects().some(([,o])=>find(o));
}
function fontNames(doc){
  const names=new Set();
  for (const [,o] of doc.context.enumerateIndirectObjects()){
    if (o instanceof PDFDict && o.get(PDFName.of('Type'))===PDFName.of('Font')){
      const bn=o.lookup(PDFName.of('BaseFont'));
      if (bn) names.add(String(bn));
      const st=o.lookup(PDFName.of('Subtype')); if(st) names.add(' subtype='+String(st));
    }
  }
  return [...names];
}

const candidates = process.argv.slice(2);
for (const path of candidates){
  const bytes = await readFile(path);
  const doc = await PDFDocument.load(bytes, {updateMetadata:false});
  const pages = doc.getPages().map(p=>{ const s=p.getSize(); return `${Math.round(s.width)}x${Math.round(s.height)} rot=${p.getRotation().angle}`;});
  // text via pdfjs
  let texts=[];
  try{
    const task=getDocument({data:new Uint8Array(bytes), useSystemFonts:true});
    const pdf=await task.promise;
    for(let i=1;i<=pdf.numPages;i++){
      const c=await (await pdf.getPage(i)).getTextContent();
      texts.push(c.items.flatMap(it=>('str' in it && it.str.trim())?[it.str]:[]).join(' '));
    }
    await task.destroy();
  }catch(e){ texts=[`ERR ${e.message}`]; }
  const latin = bytes.toString('latin1');
  console.log(JSON.stringify({
    path, bytes: bytes.length, header: latin.slice(0,8), pages: doc.getPageCount(), pageSizes: pages,
    hasUnembeddedFonts: hasUnembedded(doc), fonts: fontNames(doc),
    hasEncryptToken: latin.includes('/Encrypt'), hasOutputIntents: latin.includes('OutputIntents'), hasPdfaid: latin.toLowerCase().includes('pdfaid'),
    text: texts,
  }, null, 1));
}
