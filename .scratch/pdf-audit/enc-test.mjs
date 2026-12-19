import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const bytes = await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/protected.pdf');
for (const opts of [{}, { updateMetadata: false, throwOnInvalidObject: true }, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: true }]) {
  try { await PDFDocument.load(bytes, opts); console.log(JSON.stringify(opts), 'loaded'); }
  catch (e) { console.log(JSON.stringify(opts), '->', e.constructor.name, '|', e.name, '|', String(e.message).slice(0, 150)); }
}
