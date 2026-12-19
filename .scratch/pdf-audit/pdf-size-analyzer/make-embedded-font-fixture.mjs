import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFileSync, writeFileSync } from 'node:fs';

const doc = await PDFDocument.create();
doc.registerFontkit(fontkit);
const font = await doc.embedFont(readFileSync('dist/client/pdf-assets/standard_fonts/LiberationSans-Regular.ttf'), { subset: false });
const page = doc.addPage([595, 842]);
page.drawText('Embedded Liberation Sans on a normal page', { x: 48, y: 760, size: 18, font, color: rgb(0, 0, 0) });
// pdf-lib saves with object streams by default (useObjectStreams: true).
writeFileSync('.scratch/pdf-audit/pdf-size-analyzer/embedded-font-objstm.pdf', await doc.save());

const back = await PDFDocument.load(readFileSync('.scratch/pdf-audit/pdf-size-analyzer/embedded-font-objstm.pdf'));
const fontDicts = back.getPages()[0].node.Resources()?.lookup(back.context.obj('Font'));
const names = [];
if (fontDicts) for (const key of fontDicts.keys()) {
  const fd = fontDicts.lookup(key);
  names.push(fd?.lookup?.(back.context.obj('BaseFont'))?.toString());
}
console.log('font resources after reload:', names);
