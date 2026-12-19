import { run, encrypt, inspect } from '@arshad-shah/qpdf-wasm';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const src = new Uint8Array(await readFile(`${CORPUS}/one-page.pdf`));

async function tryOpen(bytes, password) {
  const r = await run(['--json', '--json-key=encrypt', `--password=${password}`, 'input.pdf'], { 'input.pdf': bytes });
  if (r.exitCode !== 0) return `qpdf exit ${r.exitCode}: ${r.stderr.trim().slice(0, 80)}`;
  const j = JSON.parse(r.stdout);
  return `qpdf ok userPw=${j.encrypt.userpasswordmatched} ownerPw=${j.encrypt.ownerpasswordmatched}`;
}

async function tryPdfjs(bytes, password) {
  try {
    const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
    const doc = await task.promise;
    const n = doc.numPages;
    await task.destroy();
    return `pdfjs ok pages=${n}`;
  } catch (e) {
    return `pdfjs ${e.name}: ${e.message}`;
  }
}

for (const len of [126, 127, 128, 129, 200]) {
  const pw = 'A'.repeat(len);
  const out = await encrypt(src, { userPassword: pw, ownerPassword: 'owner-secret' });
  console.log(`--- len ${len} ---`);
  for (const cand of [len, 127, 128, 200].filter((v, i, a) => a.indexOf(v) === i)) {
    const c = 'A'.repeat(cand);
    console.log(`candidate ${cand}: ${await tryOpen(out.bytes, c)} | ${await tryPdfjs(out.bytes, c)}`);
  }
}

// NUL password
const nulPw = 'abc\u0000def';
const nulOut = await encrypt(src, { userPassword: nulPw, ownerPassword: 'owner-secret' });
console.log('--- NUL ---');
console.log('full:', await tryPdfjs(nulOut.bytes, nulPw));
console.log('abc:', await tryPdfjs(nulOut.bytes, 'abc'));
console.log('qpdf full:', await tryOpen(nulOut.bytes, nulPw));
