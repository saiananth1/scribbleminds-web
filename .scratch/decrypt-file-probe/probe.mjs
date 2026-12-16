// Probe for decrypt-file landing.
// Mirrors src/tools/suite/files-extras.ts exactly:
//   ENC_MAGIC, deriveKey (PBKDF2/SHA-256/120000 -> AES-GCM 256, non-extractable),
//   encrypt-file branch layout, decrypt-file branch slicing/errors/naming.
// Salt/IV below are FIXED constants only so the fixture is reproducible on rerun;
// the real Encrypt File branch draws both with crypto.getRandomValues (16 and 12
// bytes). Format offsets, algorithms and lengths are unchanged by that choice.
// Node's global crypto.subtle is a WebCrypto implementation: same algorithm
// names and parameters as the browser code it mirrors here.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fixtureDir = join(root, 'tests', 'fixtures', 'examples', 'decrypt-file');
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

// Mirror of the encrypt-file branch, with salt/iv injected for determinism.
async function encryptMirror(plain, passphrase, salt, iv) {
  if (passphrase.length < 8) throw new Error('Enter a passphrase of at least 8 characters.');
  const key = await deriveKey(passphrase, salt);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  const out = new Uint8Array(ENC_MAGIC.length + salt.length + iv.length + cipher.length);
  out.set(ENC_MAGIC, 0);
  out.set(salt, ENC_MAGIC.length);
  out.set(iv, ENC_MAGIC.length + salt.length);
  out.set(cipher, ENC_MAGIC.length + salt.length + iv.length);
  return out;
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
  Buffer.from('Decrypt File worked-example notes\nThe recovered file must match these bytes exactly.\n', 'utf8'),
  Buffer.from([0x00, 0x01, 0x02, 0x7f, 0x80, 0xfe, 0xff, 0x0a]),
  Buffer.from('end of fixture\n', 'utf8'),
]);

// Fixed fixture salt (16 bytes) and IV (12 bytes) — layout identical to random draw.
const salt = new Uint8Array(Array.from({ length: 16 }, (_, i) => i)); // 00..0f
const iv = new Uint8Array(Array.from({ length: 12 }, (_, i) => 0xa0 + i)); // a0..ab

const enc = await encryptMirror(plain, PASSPHRASE, salt, iv);
writeFileSync(join(fixtureDir, 'notes.txt'), plain);
writeFileSync(join(fixtureDir, 'notes.txt.enc'), enc);

console.log(JSON.stringify({
  plaintextBytes: plain.length,
  plaintextSha256: sha256(plain),
  ciphertextBytes: enc.length,
  ciphertextSha256: sha256(enc),
  overheadBytes: enc.length - plain.length,
  magicHex: Buffer.from(enc.subarray(0, 7)).toString('hex'),
  saltHex: Buffer.from(enc.subarray(7, 23)).toString('hex'),
  ivHex: Buffer.from(enc.subarray(23, 35)).toString('hex'),
  cipherSegmentBytes: enc.length - 35,
}, null, 2));

check('layout: total = plain + 51 (7 magic + 16 salt + 12 IV + 16 tag)', enc.length === plain.length + 51, `${enc.length} vs plain ${plain.length}`);
check('layout: magic bytes are SMENC1\\n (53 4d 45 4e 43 31 0a)', Buffer.from(enc.subarray(0, 7)).equals(Buffer.from(ENC_MAGIC)));
check('layout: salt occupies bytes 7..22', Buffer.from(enc.subarray(7, 23)).equals(Buffer.from(salt)));
check('layout: iv occupies bytes 23..34', Buffer.from(enc.subarray(23, 35)).equals(Buffer.from(iv)));
check('layout: cipher segment = plain + 16 (default tag appended, no tagLength in code)', enc.length - 35 === plain.length + 16);
check('ciphertext does not contain plaintext head token', !Buffer.from(enc).includes(Buffer.from('worked-example', 'utf8')));

const dec = await decryptMirror(new Uint8Array(enc), PASSPHRASE, 'notes.txt.enc');
check('round-trip: decrypted bytes byte-equal plaintext', Buffer.from(dec.plain).equals(plain), `sha256=${sha256(dec.plain)}`);
check('round-trip: filename notes.txt.enc -> notes.txt', dec.originalName === 'notes.txt');
check('round-trip: meta line', dec.meta === `Decrypted to notes.txt (${plain.length} B).`, dec.meta);

await expectError('wrong passphrase -> decryption-failed message', () => decryptMirror(new Uint8Array(enc), WRONG, 'notes.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

const tamperedBody = new Uint8Array(enc); tamperedBody[tamperedBody.length - 1] ^= 1;
await expectError('flipped last ciphertext byte -> same message', () => decryptMirror(tamperedBody, PASSPHRASE, 'notes.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

const tamperedSalt = new Uint8Array(enc); tamperedSalt[7] ^= 1;
await expectError('flipped salt byte -> same message', () => decryptMirror(tamperedSalt, PASSPHRASE, 'notes.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

const tamperedIv = new Uint8Array(enc); tamperedIv[23] ^= 1;
await expectError('flipped IV byte -> same message', () => decryptMirror(tamperedIv, PASSPHRASE, 'notes.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

const truncatedTail = new Uint8Array(enc.subarray(0, enc.length - 1));
await expectError('truncated by one byte -> same message', () => decryptMirror(truncatedTail, PASSPHRASE, 'notes.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

const headerOnly = new Uint8Array(enc.subarray(0, 7 + 16 + 12));
await expectError('header+salt+IV only (no cipher) -> same message', () => decryptMirror(headerOnly, PASSPHRASE, 'notes.txt.enc'), 'Decryption failed — wrong passphrase or corrupted file.');

await expectError('bad magic (plain text) -> SMENC1 header message', () => decryptMirror(new TextEncoder().encode('not encrypted at all'), PASSPHRASE, 'notes.txt.enc'), 'This file does not start with the Scribbleminds SMENC1 header. Choose a file produced by Encrypt File.');

await expectError('3-byte file -> SMENC1 header message', () => decryptMirror(new Uint8Array([0x53, 0x4d, 0x45]), PASSPHRASE, 'x.enc'), 'This file does not start with the Scribbleminds SMENC1 header. Choose a file produced by Encrypt File.');

await expectError('empty passphrase -> passphrase message (checked before magic)', () => decryptMirror(new Uint8Array(enc), '', 'notes.txt.enc'), 'Enter the passphrase used to encrypt the file.');

await expectError('empty passphrase + bad file -> passphrase message wins', () => decryptMirror(new TextEncoder().encode('nope'), '', 'x.enc'), 'Enter the passphrase used to encrypt the file.');

// Filename recovery transforms (pure mirror of the two replaces + fallback).
for (const [input, expected] of [
  ['notes.txt.enc', 'notes.txt'],
  ['notes.txt.ENC', 'notes.txt'],
  ['encrypted-notes.txt.enc', 'notes.txt'],
  ['notes.bin', 'notes.bin'],
  ['.enc', 'decrypted-file'],
  ['encrypted-.enc', 'decrypted-file'],
]) {
  const got = (await decryptMirror(new Uint8Array(enc), PASSPHRASE, input)).originalName;
  check(`name: ${JSON.stringify(input)} -> ${JSON.stringify(expected)}`, got === expected, `got ${JSON.stringify(got)}`);
}

// Empty-plaintext encrypt/decrypt round-trip (no minimum-size check in either branch).
const emptyEnc = await encryptMirror(new Uint8Array(0), PASSPHRASE, salt, iv);
const emptyDec = await decryptMirror(emptyEnc, PASSPHRASE, 'empty.txt.enc');
check('empty plaintext round-trips to 0 bytes, encrypted size 51', emptyEnc.length === 51 && emptyDec.plain.length === 0 && emptyDec.meta === 'Decrypted to empty.txt (0 B).', emptyDec.meta);

// Cross-check: a second encryption with a different fixed salt/IV still decrypts
// with the same passphrase (per-file salt/IV travel in the file, not the password).
const salt2 = new Uint8Array(16).fill(0x5a);
const iv2 = new Uint8Array(12).fill(0x3c);
const enc2 = await encryptMirror(plain, PASSPHRASE, salt2, iv2);
const dec2 = await decryptMirror(enc2, PASSPHRASE, 'notes.txt.enc');
check('different salt/IV, same passphrase -> same plaintext', Buffer.from(dec2.plain).equals(plain) && !Buffer.from(enc2).equals(Buffer.from(enc)));

console.log(failures === 0 ? 'PROBE OK' : `PROBE FAILURES: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
