import { readFile, writeFile } from 'node:fs/promises';
import { decrypt } from '@arshad-shah/qpdf-wasm';
import { PDFDocument } from 'pdf-lib';

const encPath = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/encrypted-content.pdf';
const enc = new Uint8Array(await readFile(encPath));

// Node-side reproduction of what the tool does
try {
  const doc = await PDFDocument.load(enc, { ignoreEncryption: true, updateMetadata: false });
  console.log('load ok, pages=', doc.getPageCount());
  const out = await PDFDocument.create();
  const copied = await out.copyPages(doc, [0, 2]);
  console.log('copyPages ok', copied.length);
} catch (e) {
  console.log('node reproduction error:', e.message);
}

// Decrypted twin for comparison
const plain = await decrypt(enc, 'secret');
const plainPath = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/decrypted-content.pdf';
await writeFile(plainPath, plain.bytes);
console.log('wrote decrypted twin', plainPath, plain.bytes.length);
