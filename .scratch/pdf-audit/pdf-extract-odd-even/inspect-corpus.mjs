import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const names = ['acroform.pdf','attachment.pdf','blank-mixed.pdf','corrupt.pdf','images.pdf','mixed-sizes.pdf','not-a-pdf.pdf','one-page.pdf','protected.pdf','rotated.pdf','scanned.pdf','simple-3p.pdf','sixty-pages.pdf','tables.pdf','twelve-pages.pdf','zero-byte.pdf'];
for (const name of names) {
  const bytes = await readFile(`${dir}/${name}`);
  let libInfo = '';
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    libInfo = `${doc.getPageCount()} pages sizes=${doc.getPages().slice(0,4).map(p=>{const s=p.getSize();return `${Math.round(s.width)}x${Math.round(s.height)}@${p.getRotation().angle}`;}).join(',')}`;
  } catch (e) { libInfo = `pdf-lib ERROR: ${e.message}`; }
  let jsInfo = '';
  try {
    const task = getDocument({ data: new Uint8Array(bytes), stopAtErrors: true, disableWorkerRendering: true });
    const doc = await task.promise;
    const texts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      texts.push(c.items.map(it => 'str' in it ? it.str : '').join(' ').replace(/\s+/g, ' ').trim().slice(0, 18));
    }
    jsInfo = `${doc.numPages} pages texts=${JSON.stringify(texts.slice(0, 6))}${texts.length > 6 ? '…' : ''}`;
    await task.destroy();
  } catch (e) { jsInfo = `pdfjs ERROR: ${e.message}`; }
  console.log(`${name} (${bytes.length}B):\n  ${libInfo}\n  ${jsInfo}`);
}
