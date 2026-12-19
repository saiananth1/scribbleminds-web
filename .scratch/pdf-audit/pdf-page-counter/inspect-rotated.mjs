import fs from 'node:fs';
import { PDFDocument } from '/Users/sai/Documents/Scribbleminds/node_modules/pdf-lib/cjs/index.js';
const dir = '.scratch/pdf-edge-corpus/files';
for (const name of ['rotated.pdf','mixed-sizes.pdf','blank-mixed.pdf']) {
  const doc = await PDFDocument.load(fs.readFileSync(`${dir}/${name}`), { ignoreEncryption: true, updateMetadata: false });
  console.log(name, 'pages:', doc.getPageCount());
  doc.getPages().forEach((p, i) => {
    const s = p.getSize();
    console.log(`  p${i+1} ${s.width}x${s.height} rotation=${p.getRotation().angle}`);
  });
}
