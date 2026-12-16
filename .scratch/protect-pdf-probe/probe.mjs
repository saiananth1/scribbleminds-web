// Probe: replicate qpdf-worker.ts protect branch in Node using repo qpdf-wasm package.
// Worker: encrypt(input, { userPassword: password, ownerPassword: random 32-byte hex })
// qpdf-wasm encrypt() passes --bits=256 (verified in dist/index.js line 133).
import { PDFDocument } from 'pdf-lib';
import { encrypt, run } from '@arshad-shah/qpdf-wasm';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writeFile } from 'node:fs/promises';

const password = 'Montréal-étoile'; // same UTF-8 password as advanced-pdf.spec.ts

async function readText(bytes, pw) {
  const task = getDocument({ data: new Uint8Array(bytes), password: pw, useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      pages.push(tc.items.flatMap((it) => ('str' in it ? [it.str] : [])).join(' '));
    }
    return pages;
  } finally { await task.destroy(); }
}

async function expectPasswordFailure(label, bytes, pw) {
  try { const r = await readText(bytes, pw); console.log(label, 'UNEXPECTED OK', r); }
  catch (e) { console.log(label, 'rejected name=', e?.name, 'code=', e?.code, 'msg=', String(e?.message||'').slice(0,120)); }
}

const pdf = await PDFDocument.create();
pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
const input = await pdf.save();
console.log('input bytes', input.length, 'password utf8 bytes', new TextEncoder().encode(password).byteLength);

// mimic worker owner password generation
const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2,'0')).join('');
console.log('ownerPassword hex len', ownerPassword.length);
const result = await encrypt(input, { userPassword: password, ownerPassword });
console.log('encrypt warnings', result.warnings, 'output bytes', result.bytes.length);
await writeFile(new URL('./protected-probe.pdf', import.meta.url), result.bytes);
await writeFile(new URL('./source-statement-probe.pdf', import.meta.url), input);

// Inspect encryption dict via qpdf --json (encrypt + trailer object)
for (const args of [
  ['--json','--json-key=encrypt','--json-key=pages','--password='+password,'input.pdf'],
  ['--json','--json-object=trailer','--password='+password,'input.pdf'],
]) {
  const insp = await run(args, { 'input.pdf': result.bytes });
  console.log('RUN args', args.join(' '), 'exit', insp.exitCode);
  console.log(insp.stdout.slice(0, 4000));
  if (insp.stderr) console.log('stderr', insp.stderr.slice(0,1000));
}

// Raw trailer scan for /Encrypt dict markers (V R CF etc) - strings may be in object streams? qpdf output uncompressed?
const raw = new TextDecoder('latin1').decode(result.bytes);
for (const key of ['/V ','/R ','/P ','/CF','/StmF','/StrF','/CFM','/Length','/OE','/UE','/Filter','/SubFilter','Identity','AESV2','AESV3','V2']) {
  const idx = raw.indexOf(key);
  if (idx>=0) console.log('raw contains', JSON.stringify(key), 'at', idx, JSON.stringify(raw.slice(Math.max(0,idx-40), idx+120)));
}
console.log('raw has /Encrypt', raw.includes('/Encrypt'));

await expectPasswordFailure('no password:', result.bytes, undefined);
await expectPasswordFailure('wrong password:', result.bytes, 'wrong');
console.log('correct password:', await readText(result.bytes, password));
console.log('owner password (random, probe-only) opens:', await readText(result.bytes, ownerPassword).catch(e=>e?.name+':'+String(e?.message||'')));

// Already-encrypted guard replication (worker line 59)
const insp2 = await run(['--json','--json-key=encrypt','--json-key=pages','input.pdf'], {'input.pdf': result.bytes});
console.log('already-encrypted inspection exit', insp2.exitCode, insp2.stdout.slice(0,2000), insp2.stderr.slice(0,500));
