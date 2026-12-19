import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';

const dir = '.scratch/pdf-edge-corpus/files';
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.pdf'))) {
  try {
    const doc = await PDFDocument.load(fs.readFileSync(`${dir}/${f}`), { ignoreEncryption: true, updateMetadata: false });
    const pages = doc.getPages();
    const info = pages.slice(0, 4).map((p) => {
      const s = p.getSize();
      const contents = p.node.Contents();
      return `${Math.round(s.width)}x${Math.round(s.height)} rot=${p.getRotation().angle} contents=${contents ? 'y' : 'n'}`;
    }).join(' | ');
    console.log(`${f}: ${pages.length} pages :: ${info}${pages.length > 4 ? ' ...' : ''}`);
  } catch (e) {
    console.log(`${f}: LOAD FAIL ${String(e.message).split('\n')[0]}`);
  }
}
