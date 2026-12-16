// Probe for decrypt-text landing fixture.
// Mirrors src/tools/suite/security-suite.ts exactly:
//  - toBase64(bytes, urlSafe) / fromBase64(input) helpers (lines 30-44)
//  - deriveAesKey: PBKDF2, salt from packed bytes, 120_000 iterations,
//    SHA-256, AES-GCM 256 (lines 46-61)
//  - encrypt-text branch: 16-byte random salt, 12-byte random IV,
//    subtle.encrypt({name:'AES-GCM', iv}), packed salt||iv||cipher,
//    text `sm1:${toBase64(packed, true)}` (lines 179-200)
//  - decrypt-text branch: trim, optional `sm1:` strip, fromBase64,
//    packed.length < 29 check, salt [0,16), iv [16,28), cipher [28..],
//    subtle.decrypt({name:'AES-GCM', iv}), TextDecoder().decode (202-228)
// Equivalence: Node's global crypto is WebCrypto (crypto.subtle) with the
// same algorithm parameters; the only deliberate change for a reproducible
// fixture is fixed salt/IV bytes instead of crypto.getRandomValues, which
// the decrypt branch does not depend on (it slices them from the payload).
// The passphrase below is a throwaway fixture password, not a real secret.
import { writeFileSync, mkdirSync } from 'node:fs';

const PASSPHRASE = 'probe-throwaway-passphrase-7';
const WRONG = 'probe-wrong-passphrase-9';
const PLAINTEXT = 'Meet at the north gate at 09:30. Bring the blue folder.';

function toBase64(bytes, urlSafe = false) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

function fromBase64(input) {
  const normalized = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(passphrase, salt) {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptMirror(input, passphrase, salt, iv) {
  const key = await deriveAesKey(passphrase, salt);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(input)),
  );
  const packed = new Uint8Array(salt.length + iv.length + cipher.length);
  packed.set(salt, 0);
  packed.set(iv, 16);
  packed.set(cipher, 28);
  return { text: `sm1:${toBase64(packed, true)}`, packed, cipher };
}

// Verbatim branch logic from the decrypt-text slug (errors included).
async function decryptMirror(rawInput, passphrase) {
  const raw = String(rawInput || '').trim();
  const pass = String(passphrase || '');
  if (!raw) throw new Error('Paste encrypted ciphertext to decrypt.');
  if (!pass) throw new Error('Enter the decryption passphrase.');
  const payload = raw.startsWith('sm1:') ? raw.slice(4) : raw;
  let packed;
  try {
    packed = fromBase64(payload);
  } catch {
    throw new Error('Invalid ciphertext format.');
  }
  if (packed.length < 29) throw new Error('Ciphertext is too short or corrupted.');
  const salt = new Uint8Array(packed.slice(0, 16));
  const iv = new Uint8Array(packed.slice(16, 28));
  const cipher = new Uint8Array(packed.slice(28));
  try {
    const key = await deriveAesKey(pass, salt);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return { meta: 'Decrypted successfully in your browser.', text: new TextDecoder().decode(plain) };
  } catch {
    throw new Error('Decryption failed. Verify your passphrase and ciphertext.');
  }
}

async function outcome(label, fn) {
  try {
    const r = await fn();
    console.log(`${label}: OK text=${JSON.stringify(r.text)}`);
    return { ok: true, text: r.text };
  } catch (e) {
    console.log(`${label}: ERROR ${JSON.stringify(e.message)}`);
    return { ok: false, error: e.message };
  }
}

// Fixed salt/IV for a deterministic fixture (decrypt slices them out anyway).
const salt = Uint8Array.from({ length: 16 }, (_, i) => i + 1); // 01..10 hex-ish sequence
const iv = Uint8Array.from({ length: 12 }, (_, i) => 0xa0 + i);

const enc = await encryptMirror(PLAINTEXT, PASSPHRASE, salt, iv);
const plainBytes = new TextEncoder().encode(PLAINTEXT).length;
console.log(`plaintext bytes=${plainBytes} cipher bytes=${enc.cipher.length} packed bytes=${enc.packed.length}`);
console.log(`overhead packed-plaintext=${enc.packed.length - plainBytes} (16 salt + 12 iv + 16 tag)`);
console.log(`ciphertext=${enc.text}`);

const good = await outcome('correct passphrase, sm1: prefix', () => decryptMirror(enc.text, PASSPHRASE));
const noPrefix = await outcome('correct passphrase, no sm1: prefix', () => decryptMirror(enc.text.slice(4), PASSPHRASE));
const wrong = await outcome('wrong passphrase', () => decryptMirror(enc.text, WRONG));

// Truncated: drop last 8 base64url chars of the payload (still >= 29 packed bytes)
const truncated = enc.text.slice(0, -8);
const trunc = await outcome('truncated ciphertext (last 8 chars dropped)', () => decryptMirror(truncated, PASSPHRASE));

// Tampered: flip one payload char in the middle
const mid = Math.floor(enc.text.length / 2);
const tampered = enc.text.slice(0, mid) + (enc.text[mid] === 'A' ? 'B' : 'A') + enc.text.slice(mid + 1);
const tamp = await outcome('one payload character changed', () => decryptMirror(tampered, PASSPHRASE));

const malformed = await outcome('malformed base64', () => decryptMirror('sm1:not-valid!!!', PASSPHRASE));
const short = await outcome('too short (sm1:AAAA)', () => decryptMirror('sm1:AAAA', PASSPHRASE));
const emptyRaw = await outcome('empty ciphertext', () => decryptMirror('', PASSPHRASE));
const emptyPass = await outcome('empty passphrase', () => decryptMirror(enc.text, ''));

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}
assert(good.ok && good.text === PLAINTEXT, 'correct passphrase round-trips exactly');
assert(noPrefix.ok && noPrefix.text === PLAINTEXT, 'sm1: prefix is optional on decrypt');
assert(!wrong.ok && wrong.error === 'Decryption failed. Verify your passphrase and ciphertext.', 'wrong passphrase message');
assert(!trunc.ok && trunc.error === 'Decryption failed. Verify your passphrase and ciphertext.', 'truncated message');
assert(!tamp.ok && tamp.error === 'Decryption failed. Verify your passphrase and ciphertext.', 'tampered message');
assert(!malformed.ok && malformed.error === 'Invalid ciphertext format.', 'malformed message');
assert(!short.ok && short.error === 'Ciphertext is too short or corrupted.', 'short message');
assert(!emptyRaw.ok && emptyRaw.error === 'Paste encrypted ciphertext to decrypt.', 'empty ciphertext message');
assert(!emptyPass.ok && emptyPass.error === 'Enter the decryption passphrase.', 'empty passphrase message');
assert(enc.packed.length === 16 + 12 + plainBytes + 16, 'packed layout arithmetic');

const cases = {
  // NOTE: no passphrase in the fixture file. The throwaway fixture passphrase
  // lives only in this probe and in the Playwright spec that replays it.
  plaintext: PLAINTEXT,
  plaintextUtf8Bytes: plainBytes,
  ciphertext: enc.text,
  ciphertextWithoutPrefix: enc.text.slice(4),
  packedBytes: enc.packed.length,
  layout: 'sm1: + base64url(salt 16 bytes || iv 12 bytes || ciphertext || 16-byte GCM tag)',
  truncatedCiphertext: truncated,
  tamperedCiphertext: tampered,
  malformedCiphertext: 'sm1:not-valid!!!',
  shortCiphertext: 'sm1:AAAA',
  errors: {
    wrongPassphraseOrTamperedOrTruncated: 'Decryption failed. Verify your passphrase and ciphertext.',
    malformed: 'Invalid ciphertext format.',
    tooShort: 'Ciphertext is too short or corrupted.',
    emptyCiphertext: 'Paste encrypted ciphertext to decrypt.',
    emptyPassphrase: 'Enter the decryption passphrase.',
  },
};
mkdirSync('tests/fixtures/examples/decrypt-text', { recursive: true });
writeFileSync('tests/fixtures/examples/decrypt-text/cases.json', `${JSON.stringify(cases, null, 2)}\n`);
console.log('wrote tests/fixtures/examples/decrypt-text/cases.json');
console.log('ALL PROBE ASSERTIONS PASSED');
