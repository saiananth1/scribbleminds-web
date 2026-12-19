import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const names = process.argv.slice(2);
for (const name of names) {
  try {
    const bytes = await readFile(`${dir}/${name}`);
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const seen = new Set();
    const list = [];
    for (const [index, page] of pdf.getPages().entries()) {
      const walk = (resources, depth = 0) => {
        const xo = resources?.lookup(PDFName.of('XObject'));
        if (!(xo instanceof PDFDict)) return;
        for (const [key, ref] of xo.entries()) {
          const obj = pdf.context.lookup(ref);
          if (!(obj instanceof PDFRawStream) || seen.has(obj)) continue;
          seen.add(obj);
          const subtype = obj.dict.lookup(PDFName.of('Subtype'));
          if (subtype === PDFName.of('Form')) {
            const res = obj.dict.lookup(PDFName.of('Resources'));
            if (res instanceof PDFDict) walk(res, depth + 1);
            continue;
          }
          if (subtype !== PDFName.of('Image')) continue;
          const str = (n) => { const v = obj.dict.lookup(PDFName.of(n)); return v ? v.toString() : null; };
          list.push({ page: index + 1, key: key.toString(), filter: str('Filter'), cs: str('ColorSpace'), bpc: str('BitsPerComponent'), w: str('Width'), h: str('Height'), len: obj.getContents().length, keys: obj.dict.keys().map(k => k.toString()).join(',') });
        }
      };
      walk(page.node.Resources());
      const inherited = page.node.Resources();
      if (inherited) walk(inherited);
    }
    console.log(`== ${name}: pages=${pdf.getPageCount()} images=${list.length}`);
    for (const item of list) console.log('   ', JSON.stringify(item));
  } catch (e) {
    console.log(`== ${name}: LOAD FAILED: ${e.message}`);
  }
}
