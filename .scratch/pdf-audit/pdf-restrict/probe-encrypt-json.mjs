import { run, encrypt } from '@arshad-shah/qpdf-wasm';
import { readFile } from 'node:fs/promises';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const bytes = new Uint8Array(await readFile(`${CORPUS}/simple-3p.pdf`));
const out = await encrypt(bytes, {
  userPassword: '',
  ownerPassword: 'owner-secret',
  permissions: { print: 'none', modify: 'none', extract: false, annotate: false, form: false, assemble: false, modifyOther: false },
});
const r = await run(['--json', '--json-key=encrypt', 'input.pdf'], { 'input.pdf': out.bytes });
console.log(r.exitCode);
console.log(r.stdout);
console.log(r.stderr);
