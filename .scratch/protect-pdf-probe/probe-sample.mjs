import { readFile } from 'node:fs/promises';
import { encrypt } from '@arshad-shah/qpdf-wasm';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const password = 'Montréal-étoile';
const input = await readFile(new URL('../../public/examples/protect-pdf/sample-statement.pdf', import.meta.url));
console.log('sample bytes', input.length);
async function readText(bytes, pw) {
  const task = getDocument({ data: new Uint8Array(bytes), password: pw, useSystemFonts: true });
  try {
    const doc = await task.promise;
    const tc = await (await doc.getPage(1)).getTextContent();
    return tc.items.flatMap((i) => ('str' in i ? [i.str] : [])).join(' ');
  } finally { await task.destroy(); }
}
const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const result = await encrypt(new Uint8Array(input), { userPassword: password, ownerPassword });
console.log('protected bytes', result.bytes.length, 'warnings', result.warnings);
for (const [label, pw] of [['no pw', undefined], ['wrong', 'wrong'], ['correct', password]]) {
  try { console.log(label, 'OK =>', await readText(result.bytes, pw)); }
  catch (e) { console.log(label, 'rejected', e?.name, String(e?.message || '')); }
}
console.log('source still opens:', await readText(input, undefined));
