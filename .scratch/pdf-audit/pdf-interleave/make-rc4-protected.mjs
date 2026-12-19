// Build an RC4-128 encrypted fixture with real page content using the repo's bundled qpdf wasm.
// (The site's Protect PDF tool uses AES-256, which pdf-interleave happens to reject; the
// legacy RC4 flavour is the one pdf-lib can parse without decrypting, so it exercises the
// silent-acceptance path with real content.)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, inspect } from '@arshad-shah/qpdf-wasm';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(HERE, '../../pdf-edge-corpus/files');
const OUT = path.join(HERE, 'fixtures/protected-rc4-with-content.pdf');

const input = new Uint8Array(await readFile(path.join(CORPUS, 'simple-3p.pdf')));
const args = [
  '--allow-weak-crypto', '--object-streams=disable', '--force-version=1.4',
  '--encrypt', 'audit-secret-1', 'audit-owner-1', '128', '--use-aes=n', '--', 'input.pdf', 'output.pdf',
];
const result = await run(args, { 'input.pdf': input });
if (result.exitCode !== 0) throw new Error(`qpdf exited ${result.exitCode}: ${result.stderr}`);
const bytes = result.files['output.pdf'];
await writeFile(OUT, bytes);
const info = await inspect(bytes, 'audit-secret-1');
console.log('wrote', OUT, bytes.length, 'bytes; encrypted:', info.encrypted, 'pages:', info.pageCount);
