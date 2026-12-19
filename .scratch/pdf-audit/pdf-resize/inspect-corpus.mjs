import { PDFDocument } from 'pdf-lib';
import { readFile, readdir } from 'node:fs/promises';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
for (const name of (await readdir(dir)).sort()) {
  if (!name.endsWith('.pdf')) continue;
  try {
    const bytes = await readFile(`${dir}/${name}`);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const pages = doc.getPages().map((p) => {
      const mb = p.getMediaBox();
      return `${Math.round(mb.width)}x${Math.round(mb.height)}@${p.getRotation().angle}`;
    });
    let fields = 0;
    try { fields = doc.getForm().getFields().length; } catch {}
    console.log(name.padEnd(18), `pages=${doc.getPageCount()}`.padEnd(10), `enc=${doc.isEncrypted}`.padEnd(10), `fields=${fields}`.padEnd(8), pages.slice(0, 6).join(' '), pages.length > 6 ? '…' : '');
  } catch (e) {
    console.log(name.padEnd(18), 'LOAD-ERROR', e.message);
  }
}
