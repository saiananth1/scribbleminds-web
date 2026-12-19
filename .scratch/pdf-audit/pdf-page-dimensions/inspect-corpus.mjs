import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
for (const name of fs.readdirSync(dir).sort()) {
  if (!/\.pdf$/i.test(name)) continue;
  const p = path.join(dir, name);
  const buf = fs.readFileSync(p);
  try {
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
    const pages = doc.getPages();
    const sizes = pages.map((pg, i) => {
      const s = pg.getSize();
      const r = pg.getRotation().angle;
      return `${i + 1}:${s.width.toFixed(1)}x${s.height.toFixed(1)}@${r}`;
    });
    console.log(`${name}: ${pages.length} pages | ${sizes.slice(0, 8).join(' ')}${sizes.length > 8 ? ' ...' : ''}`);
  } catch (e) {
    console.log(`${name}: ERROR ${e.message}`);
  }
}
