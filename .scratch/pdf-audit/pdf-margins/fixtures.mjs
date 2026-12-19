import { PDFDocument } from 'pdf-lib';
import { readFile, readdir } from 'node:fs/promises';
const dir = '.scratch/pdf-edge-corpus/files';
for (const name of (await readdir(dir)).filter(n => n.endsWith('.pdf')).sort()) {
  try {
    const bytes = await readFile(`${dir}/${name}`);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const pages = doc.getPages().map(p => {
      const mb = p.getMediaBox();
      return `${Math.round(mb.width)}x${Math.round(mb.height)}@${mb.x},${mb.y} rot=${p.getRotation().angle}`;
    });
    console.log(`${name}: pages=${doc.getPageCount()} ${pages.slice(0, 4).join(' | ')}${pages.length > 4 ? ' ...' : ''}`);
  } catch (e) {
    console.log(`${name}: LOAD FAIL: ${String(e.message).slice(0, 120)}`);
  }
}
