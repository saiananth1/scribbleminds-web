import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from '/Users/sai/Documents/Scribbleminds/node_modules/pdf-lib/cjs/index.js';
import { getDocument } from '/Users/sai/Documents/Scribbleminds/node_modules/pdfjs-dist/legacy/build/pdf.mjs';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const names = ['simple-3p.pdf','mixed-sizes.pdf','rotated.pdf','images.pdf','tables.pdf','acroform.pdf','attachment.pdf','scanned.pdf','one-page.pdf','twelve-pages.pdf','sixty-pages.pdf','blank-mixed.pdf','corrupt.pdf','zero-byte.pdf','not-a-pdf.pdf','protected.pdf'];
for (const name of names) {
  const p = path.join(dir, name);
  const buf = fs.readFileSync(p);
  let libPages = '-', jsPages = '-', err = '';
  try { libPages = PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false }).then(d => d.getPageCount()); libPages = await libPages; } catch (e) { err += `lib:${e.message.slice(0,60)} `; }
  try {
    const task = getDocument({ data: new Uint8Array(buf), stopAtErrors: true });
    const doc = await task.promise;
    jsPages = doc.numPages;
    await task.destroy();
  } catch (e) { err += `js:${String(e.message).slice(0,60)}`; }
  console.log(`${name.padEnd(18)} size=${String(buf.length).padStart(6)} pdf-lib=${libPages} pdfjs=${jsPages} ${err}`);
}
