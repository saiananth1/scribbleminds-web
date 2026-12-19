import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const dir = '.scratch/pdf-edge-corpus/files';
for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.pdf'))) {
  const path = `${dir}/${name}`;
  try {
    const doc = await PDFDocument.load(fs.readFileSync(path), { ignoreEncryption: true });
    const pages = doc.getPages().map((p, i) => `${i + 1}:${Math.round(p.getWidth())}x${Math.round(p.getHeight())}@${p.getRotation().angle}`);
    console.log(name, '| pages:', doc.getPageCount(), '| encrypted:', doc.isEncrypted, '|', pages.slice(0, 8).join(' '), pages.length > 8 ? '…' : '');
  } catch (e) {
    console.log(name, '| FAILED:', e.message.slice(0, 100));
  }
}
