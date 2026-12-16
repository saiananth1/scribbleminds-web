// Probe for encrypt-file landing.
// Mirrors src/tools/suite/files-extras.ts exactly:
//   ENC_MAGIC = TextEncoder('SMENC1\n'),
//   deriveKey (PBKDF2/SHA-256/120000 -> AES-GCM 256, non-extractable),
//   encrypt-file branch (passphrase <8 check, crypto.getRandomValues salt16/iv12,
//     AES-GCM encrypt with no tagLength/additionalData, MAGIC||salt||iv||cipher,
//     meta string, `${name}.enc` download),
//   decrypt-file branch slicing/errors/naming for the reverse check.
// Randomness: real code draws fresh salt/IV via crypto.getRandomValues per run.
// This probe does the same (Node WebCrypto global) and asserts STRUCTURE only:
// header bytes, total = plain+51, segment = plain+16, tag verifies via decrypt.
// Equivalence: algorithm-spec identical to the browser code; the concrete
// salt/IV/ciphertext bytes differ per run by design and are never asserted.
// The plaintext fixture is written to tests/fixtures/examples/encrypt-file/
// so the Playwright spec can replay it through the real controls.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fixtureDir = join(root, 'tests', 'fixtures', 'examples', 'encrypt-file');
mkdirSync(fixtureDir, { recursive: true });

// Throwaway fixture-only passphrase (not a real credential; never for landing copy).
const PASSPHRASE = 'fixture-passphrase-4821';
const WRONG = 'fixture-passphrase-9999';

const ENC_MAGIC = new TextEncoder().encode('SMENC1\n');

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// Mirror of the encrypt-file branch, with fresh random salt/IV per call,
// exactly as coded: minimum-length check, then getRandomValues(16)/(12),
// one AES-GCM encrypt of the whole ArrayBuffer, MAGIC||salt||iv||cipher.
async function encryptMirror(plain, passphrase, fileName) {
  if (passphrase.length < 8) throw new Error('Enter a passphrase of at least 8 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  const out = new Uint8Array(ENC_MAGIC.length + salt.length + iv.length + cipher.length);
  out.set(ENC_MAGIC, 0);
  out.set(salt, ENC_MAGIC.length);
  out.set(iv, ENC_MAGIC.length + salt.length);
  out.set(cipher, ENC_MAGIC.length + salt.length + iv.length);
  return {
    out,
    salt,
    iv,
    meta: `Encrypted ${fileName} with AES-256-GCM (PBKDF2, 120k iterations).`,
    downloadName: `${fileName}.enc`,
  };
}

// Mirror of the decrypt-file branch (passphrase check, magic check, slicing,
// derived key, error mapping, filename recovery).
async function decryptMirror(data, passphrase, fileName) {
  if (!passphrase) throw new Error('Enter the passphrase used to encrypt the file.');
  const magicOk = ENC_MAGIC.every((b, i) => data[i] === b);
  if (!magicOk) throw new Error('This file does not start with the Scribbleminds SMENC1 header. Choose a file produced by Encrypt File.');
  const salt = new Uint8Array(data.subarray(ENC_MAGIC.length, ENC_MAGIC.length + 16));
  const iv = new Uint8Array(data.subarray(ENC_MAGIC.length + 16, ENC_MAGIC.length + 28));
  const cipher = data.subarray(ENC_MAGIC.length + 28);
  const key = await deriveKey(passphrase, salt);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  } catch {
    throw new Error('Decryption failed — wrong passphrase or corrupted file.');
  }
  const originalName = fileName.replace(/\.enc$/i, '').replace(/^encrypted-/, '') || 'decrypted-file';
  return { plain: new Uint8Array(plain), originalName, meta: `Decrypted to ${originalName} (${formatBytes(plain.byteLength)}).` };
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
let failures = 0;
function check(label, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!cond) failures += 1;
}
async function expectError(label, fn, expected) {
  try {
    await fn();
    check(label, false, 'no error thrown');
  } catch (err) {
    check(label, err.message === expected, `message=${JSON.stringify(err.message)}`);
  }
}

// Fixture plaintext: two text lines, 8 binary bytes, closing line.
const plain = Buffer.concat([
  Buffer.from('Encrypt File worked-example memo\nThe selected file is read as bytes and encrypted as a whole.\n', 'utf8'),
  Buffer.from([0x00, 0x01, 0x02, 0x7f, 0x80, 0xfe, 0xff, 0x0a]),
  Buffer.from('end of fixture\n', 'utf8'),
]);
writeFileSync(join(fixtureDir, 'memo.txt'), plain);

const first = await encryptMirror(plain, PASSPHRASE, 'memo.txt');
const enc = first.out;
console.log(JSON.stringify({
  plaintextBytes: plain.length,
  plaintextSha256: sha256(plain),
  encryptedBytes: enc.length,
  overheadBytes: enc.length - plain.length,
  magicHex: Buffer.from(enc.subarray(0, 7)).toString('hex'),
  cipherSegmentBytes: enc.length - 35,
  meta: first.meta,
  downloadName: first.downloadName,
}, null, 2));

check('layout: total = plain + 51 (7 magic + 16 salt + 12 IV + 16 tag)', enc.length === plain.length + 51, `${enc.length} vs plain ${plain.length}`);
check('layout: magic bytes are SMENC1\\n (53 4d 45 4e 43 31 0a)', Buffer.from(enc.subarray(0, 7)).equals(Buffer.from(ENC_MAGIC)), Buffer.from(enc.subarray(0, 7)).toString('hex'));
check('layout: segment from byte 35 = plain + 16 (default tag appended, no tagLength in code)', enc.length - 35 === plain.length + 16);
check('layout: salt bytes 7..22 equal the drawn salt', Buffer.from(enc.subarray(7, 23)).equals(Buffer.from(first.salt)));
check('layout: iv bytes 23..34 equal the drawn iv', Buffer.from(enc.subarray(23, 35)).equals(Buffer.from(first.iv)));
check('ciphertext does not contain plaintext head token', !Buffer.from(enc).includes(Buffer.from('worked-example', 'utf8')));
check('meta line verbatim', first.meta === 'Encrypted memo.txt with AES-256-GCM (PBKDF2, 120k iterations).', first.meta);
check('download name appends .enc', first.downloadName === 'memo.txt.enc', first.downloadName);

// Interop direction 1: mirrored decrypt logic recovers the plaintext byte-for-byte.
const dec = await decryptMirror(new Uint8Array(enc), PASSPHRASE, 'memo.txt.enc');
check('interop: decrypt(mirror-encrypt) byte-equal plaintext (tag verifies)', Buffer.from(dec.plain).equals(plain), `sha256=${sha256(dec.plain)}`);
check('interop: filename memo.txt.enc -> memo.txt', dec.originalName === 'memo.txt');
check('interop: decrypt meta line', dec.meta === `Decrypted to memo.txt (${plain.length} B).`, dec.meta);

await expectError('wrong passphrase -> decryption-failed message', () => decryptMirror(new Uint8Array(enc), WRONG, 'memo.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

// Interop / randomness: a second run draws fresh salt+IV, so ciphertext differs
// while size and recoverability stay the same.
const second = await encryptMirror(plain, PASSPHRASE, 'memo.txt');
check('randomness: second run size identical (+51)', second.out.length === enc.length);
check('randomness: second run ciphertext differs (fresh salt/IV)', !Buffer.from(second.out).equals(Buffer.from(enc)));
check('randomness: salt differs between runs', !Buffer.from(second.salt).equals(Buffer.from(first.salt)));
check('randomness: iv differs between runs', !Buffer.from(second.iv).equals(Buffer.from(first.iv)));
const dec2 = await decryptMirror(new Uint8Array(second.out), PASSPHRASE, 'memo.txt.enc');
check('randomness: second run also decrypts byte-equal', Buffer.from(dec2.plain).equals(plain));

// Passphrase rules as coded (encrypt side): length < 8 refused, 8 accepted,
// empty refused with same message; no trimming applied anywhere.
await expectError('empty passphrase -> at-least-8 message', () => encryptMirror(plain, '', 'memo.txt'), 'Enter a passphrase of at least 8 characters.');
await expectError('7-character passphrase -> at-least-8 message', () => encryptMirror(plain, '1234567', 'memo.txt'), 'Enter a passphrase of at least 8 characters.');
const eight = await encryptMirror(plain, '12345678', 'memo.txt');
check('8-character passphrase accepted (boundary)', eight.out.length === plain.length + 51);
const spacey = await encryptMirror(plain, ' 1234567', 'memo.txt');
const spaceyDec = await decryptMirror(new Uint8Array(spacey.out), ' 1234567', 'memo.txt.enc');
check('leading space counts toward length and value (no trim)', Buffer.from(spaceyDec.plain).equals(plain));
await expectError('trimmed variant does not decrypt a space-prefixed passphrase', () => decryptMirror(new Uint8Array(spacey.out), '1234567', 'memo.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

// Tamper evidence on the encrypt side output: flipped byte in segment fails tag check.
const tampered = new Uint8Array(enc); tampered[tampered.length - 1] ^= 1;
await expectError('flipped last byte -> decryption-failed message', () => decryptMirror(tampered, PASSPHRASE, 'memo.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

// Empty plaintext: no minimum-size check in the encrypt or decrypt branch.
const emptyEnc = await encryptMirror(new Uint8Array(0), PASSPHRASE, 'empty.txt');
const emptyDec = await decryptMirror(new Uint8Array(emptyEnc.out), PASSPHRASE, 'empty.txt.enc');
check('empty plaintext encrypts to 51 bytes and back to 0', emptyEnc.out.length === 51 && emptyDec.plain.length === 0, emptyDec.meta);

console.log(failures === 0 ? 'PROBE OK' : `PROBE FAILURES: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
