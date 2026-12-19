import { readFile, writeFile } from 'node:fs/promises';
import { encrypt } from '@arshad-shah/qpdf-wasm';

const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const out = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-change-password';

for (const [src, dst, password] of [
  ['simple-3p.pdf', 'simple-3p-oldpass.pdf', 'oldpass123'],
  ['twelve-pages.pdf', 'twelve-pages-oldpass.pdf', 'oldpass123'],
  ['attachment.pdf', 'attachment-oldpass.pdf', 'oldpass123'],
]) {
  const bytes = await readFile(`${corpus}/${src}`);
  const result = await encrypt(bytes, { userPassword: password, ownerPassword: 'owner-secret-xyz' });
  await writeFile(`${out}/${dst}`, result.bytes);
  console.log('wrote', dst, result.bytes.length, 'warnings:', result.warnings);
}
