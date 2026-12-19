import { PDFDocument } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
const OUT = '.scratch/pdf-audit/pdf-margins/out';
for (const name of ['acroform', 'attachment', 'images', 'scanned', 'tables', 'rotated', 'simple-3p']) {
  const doc = await PDFDocument.load(await readFile(`${OUT}/${name}-margined.pdf`), { ignoreEncryption: true, updateMetadata: false });
  console.log(name, 'pages', doc.getPageCount(), 'fields', doc.getForm().getFields().length, 'annots', doc.getPages().map((p) => p.node.Annots()?.size?.() ?? 0).join(','), 'rots', doc.getPages().map((p) => p.getRotation().angle).join(','));
}
