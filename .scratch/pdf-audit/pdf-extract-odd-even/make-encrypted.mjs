import { readFile, writeFile } from 'node:fs/promises';
import { encrypt, inspect } from '@arshad-shah/qpdf-wasm';

const input = new Uint8Array(await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf'));
const secured = await encrypt(input, {
  userPassword: 'secret',
  ownerPassword: 'owner-secret',
  permissions: { print: 'full', extract: false, modify: 'none' },
});
const out = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/encrypted-content.pdf';
await writeFile(out, secured.bytes);
console.log('wrote', out, secured.bytes.length, 'bytes');
console.log(await inspect(secured.bytes, 'secret'));
