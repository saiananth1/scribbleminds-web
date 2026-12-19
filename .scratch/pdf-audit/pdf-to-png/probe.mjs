import { PDFDocument } from 'pdf-lib';
import { readFileSync } from 'node:fs';
const dir = '.scratch/pdf-edge-corpus/files';
const names = ['simple-3p','mixed-sizes','rotated','images','tables','acroform','attachment','scanned','one-page','twelve-pages','sixty-pages','blank-mixed','corrupt','zero-byte','not-a-pdf','protected'];
for (const name of names) {
  const file = `${dir}/${name}.pdf`;
  try {
    const bytes = readFileSync(file);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const dims = doc.getPages().map((p) => {
      const { width, height } = p.getSize();
      return `${Math.round(width)}x${Math.round(height)}@${p.getRotation().angle}`;
    });
    console.log(name, '| pages:', doc.getPageCount(), '|', dims.join(', '));
  } catch (e) {
    console.log(name, '| ERROR:', String(e.message).slice(0, 140));
  }
}
