import { readFile, readdir } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
for (const name of (await readdir(dir)).filter((n) => n.endsWith('.pdf')).sort()) {
  const bytes = await readFile(`${dir}/${name}`);
  let info = `${name} (${bytes.length} bytes)`;
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = doc.getPages().map((p, i) => {
      const mb = p.getMediaBox();
      const rot = p.getRotation().angle;
      return `p${i + 1}: ${Math.round(mb.width)}x${Math.round(mb.height)} rot=${rot}`;
    });
    info += ` pages=${doc.getPageCount()} ${pages.slice(0, 6).join('; ')}${pages.length > 6 ? ' …' : ''}${doc.isEncrypted ? ' ENCRYPTED' : ''}`;
  } catch (e) {
    info += ` UNREADABLE: ${e.message.split('\n')[0]}`;
  }
  console.log(info);
}
