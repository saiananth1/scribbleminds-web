import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
const dir = '.scratch/pdf-edge-corpus/files';
for (const name of ['blank-mixed.pdf', 'protected.pdf', 'acroform.pdf', 'attachment.pdf', 'rotated.pdf']) {
  const doc = await PDFDocument.load(await readFile(`${dir}/${name}`), { ignoreEncryption: true, updateMetadata: false });
  console.log(`\n== ${name} encrypted=${doc.isEncrypted} pages=${doc.getPageCount()}`);
  doc.getPages().forEach((p, i) => {
    const contents = p.node.Contents();
    const annots = p.node.Annots();
    console.log(` page ${i + 1}: contents=${contents ? contents.constructor.name : 'MISSING'} annots=${annots ? annots.size() : 0} rot=${p.getRotation().angle} box=${JSON.stringify(p.getMediaBox())}`);
    if (annots && annots.size()) {
      for (let j = 0; j < annots.size(); j++) {
        const a = annots.get(j);
        const d = doc.context.lookup(a);
        console.log('   annot', j, d?.constructor.name, d instanceof PDFDict ? d.get(PDFName.of('Subtype'))?.toString() : '');
      }
    }
  });
  const names = doc.catalog.get(PDFName.of('Names'));
  console.log(' catalog Names:', names ? names.toString() : 'none');
  console.log(' AcroForm:', doc.catalog.get(PDFName.of('AcroForm')) ? 'yes' : 'no');
}
