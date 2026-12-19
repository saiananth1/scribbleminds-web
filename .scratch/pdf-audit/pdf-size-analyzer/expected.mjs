import { PDFDocument } from 'pdf-lib';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = '.scratch/pdf-edge-corpus/files';
for (const name of readdirSync(dir).filter((n) => n.endsWith('.pdf')).sort()) {
  const path = join(dir, name);
  const size = statSync(path).size;
  let pages = 'n/a';
  let note = '';
  try {
    const doc = await PDFDocument.load(readFileSync(path), { ignoreEncryption: true, updateMetadata: false });
    pages = doc.getPageCount();
    note = doc.isEncrypted ? 'encrypted' : '';
  } catch (err) {
    note = 'LOAD FAIL: ' + String(err.message).slice(0, 80);
  }
  console.log(`${name}\t${size}\t${pages}\t${note}`);
}
