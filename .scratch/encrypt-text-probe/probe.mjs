// Probe for encrypt-text landing.
// Mirrors src/tools/suite/security-suite.ts exactly:
//  - toBase64(bytes, urlSafe) / fromBase64(input) helpers (lines 30-44)
//  - deriveAesKey: PBKDF2, 120_000 iterations, SHA-256, AES-GCM 256 (lines 46-61)
//  - encrypt-text branch: input (untrimmed), passphrase.length < 4 refusal,
//    16-byte salt + 12-byte IV via crypto.getRandomValues,
//    subtle.encrypt({name:'AES-GCM', iv}), packed salt||iv||cipher,
//    text `sm1:${toBase64(packed, true)}`,
//    meta 'Encrypted locally with AES-256-GCM + PBKDF2 (120,000 SHA-256 iterations).'
//    (lines 179-200)
//  - decrypt-text branch (202-228) mirrored here only to prove interop:
//    trim, optional sm1: strip, fromBase64, <29 check, salt [0,16), iv [16,28),
//    cipher [28..], subtle.decrypt, TextDecoder.
// Equivalence: Node's global crypto is WebCrypto (crypto.subtle /
// crypto.getRandomValues) with the same algorithm parameters as the browser
// branch. No fixed salt/IV here: the browser branch draws fresh random
// salt/IV per call, so this probe does the same and asserts structure and
// round-trip rather than a single fixed ciphertext string.
// The passphrase below is a throwaway fixture value and is never quoted on
// the landing page.
import { writeFileSync, mkdirSync } from 'node:fs';

const PASSPHRASE = 'probe-throwaway-passphrase-7';
const WRONG = 'probe-wrong-passphrase-9';
const PLAINTEXT = 'Archive the signed copy in the blue folder before Friday.';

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

// Verbatim encrypt-text branch logic (errors included); random salt/IV as coded.
async function encryptMirror(input, passphrase) {
  const text = String(input || '');
  const pass = String(passphrase || '');
  if (!text) throw new Error('Enter text to encrypt.');
  if (pass.length < 4) throw new Error('Use a passphrase of at least 4 characters.');
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);
  const key = await deriveAesKey(pass, salt);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)),
  );
  const packed = new Uint8Array(salt.length + iv.length + cipher.length);
  packed.set(salt, 0);
  packed.set(iv, 16);
  packed.set(cipher, 28);
  return {
    meta: 'Encrypted locally with AES-256-GCM + PBKDF2 (120,000 SHA-256 iterations).',
    text: `sm1:${toBase64(packed, true)}`,
    packed,
    cipher,
    salt,
    iv,
  };
}

// Verbatim decrypt-text branch (interop check only).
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
    return { ok: true, text: r.text, meta: r.meta };
  } catch (e) {
    console.log(`${label}: ERROR ${JSON.stringify(e.message)}`);
    return { ok: false, error: e.message };
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

const plainBytes = new TextEncoder().encode(PLAINTEXT).length;
const enc = await encryptMirror(PLAINTEXT, PASSPHRASE);
const enc2 = await encryptMirror(PLAINTEXT, PASSPHRASE);

console.log(`plaintext bytes=${plainBytes} cipher bytes=${enc.cipher.length} packed bytes=${enc.packed.length}`);
console.log(`output=${enc.text}`);
console.log(`output2=${enc2.text}`);
console.log(`meta=${enc.meta}`);

// Structure: sm1: prefix, base64url charset, no padding, exact decoded length.
assert(enc.text.startsWith('sm1:'), 'sm1: prefix');
assert(/^sm1:[A-Za-z0-9_-]+$/.test(enc.text), 'base64url charset after prefix');
assert(!enc.text.slice(4).includes('='), 'padding stripped');
assert(!enc.text.slice(4).includes('+') && !enc.text.slice(4).includes('/'), 'url-safe alphabet only');
const decoded = fromBase64(enc.text.slice(4));
assert(decoded.length === plainBytes + 16 + 12 + 16, 'decoded length = plain +16 salt +12 iv +16 tag');
assert(enc.packed.length === decoded.length, 'packed length matches decoded');
assert(enc.cipher.length === plainBytes + 16, 'cipher = plaintext bytes + 16-byte tag');
assert(enc.salt.length === 16 && enc.iv.length === 12, 'salt/iv sizes');
// Decoded layout slices equal the salt/iv/cipher used for this run.
assert(decoded.slice(0, 16).join(',') === enc.salt.join(','), 'bytes 0-15 are the salt');
assert(decoded.slice(16, 28).join(',') === enc.iv.join(','), 'bytes 16-27 are the IV');
assert(decoded.slice(28).join(',') === enc.cipher.join(','), 'bytes 28-end are cipher+tag');

// Randomness: second run differs yet both decrypt (fresh salt/IV per call).
assert(enc.text !== enc2.text, 'two encryptions of same plaintext+passphrase differ');
assert(
  enc.salt.join(',') !== enc2.salt.join(',') || enc.iv.join(',') !== enc2.iv.join(','),
  'salt or IV differs between runs',
);

// Interop: mirrored decrypt recovers exact plaintext; wrong passphrase fails.
const good = await outcome('decrypt correct passphrase', () => decryptMirror(enc.text, PASSPHRASE));
const good2 = await outcome('decrypt second ciphertext', () => decryptMirror(enc2.text, PASSPHRASE));
const wrong = await outcome('decrypt wrong passphrase', () => decryptMirror(enc.text, WRONG));
assert(good.ok && good.text === PLAINTEXT, 'round-trip exact plaintext');
assert(good2.ok && good2.text === PLAINTEXT, 'second ciphertext also round-trips');
assert(!wrong.ok && wrong.error === 'Decryption failed. Verify your passphrase and ciphertext.', 'wrong passphrase fails on decrypt');

// Encrypt-side refusals, verbatim.
const emptyText = await outcome('empty plaintext', () => encryptMirror('', PASSPHRASE));
const emptyPass = await outcome('empty passphrase', () => encryptMirror(PLAINTEXT, ''));
const shortPass = await outcome('3-character passphrase', () => encryptMirror(PLAINTEXT, 'abc'));
const fourPass = await outcome('4-character passphrase (minimum, should pass)', () => encryptMirror(PLAINTEXT, 'abcd'));
assert(!emptyText.ok && emptyText.error === 'Enter text to encrypt.', 'empty text message');
assert(!emptyPass.ok && emptyPass.error === 'Use a passphrase of at least 4 characters.', 'empty passphrase message (length < 4)');
assert(!shortPass.ok && shortPass.error === 'Use a passphrase of at least 4 characters.', 'short passphrase message');
assert(fourPass.ok && fourPass.text.startsWith('sm1:'), 'exactly 4 characters passes the coded check');

// Check order (branch lines 182-183): empty plaintext is refused first.
const bothEmpty = await outcome('empty plaintext and empty passphrase', () => encryptMirror('', ''));
assert(!bothEmpty.ok && bothEmpty.error === 'Enter text to encrypt.', 'empty plaintext takes precedence');

// No trimming in the encrypt branch: whitespace-only plaintext is non-empty.
const spaces = await outcome('whitespace-only plaintext', () => encryptMirror('   ', PASSPHRASE));
assert(spaces.ok && spaces.text.startsWith('sm1:'), 'whitespace-only plaintext passes the !input check (no trim)');
const spacesBack = await outcome('decrypt whitespace-only plaintext', () => decryptMirror(spaces.text, PASSPHRASE));
assert(spacesBack.ok && spacesBack.text === '   ', 'whitespace round-trips exactly');

const base64urlChars = enc.text.length - 4;
const cases = {
  // NOTE: no passphrase and no random ciphertext string in the fixture file:
  // salt/IV are fresh on every encryption, so only structural expectations
  // are stored. The throwaway passphrase lives only in this probe and in
  // the Playwright spec that replays the live tool.
  plaintext: PLAINTEXT,
  plaintextUtf8Bytes: plainBytes,
  packedBytes: decoded.length,
  base64urlChars,
  totalOutputChars: enc.text.length,
  layout: 'sm1: + base64url(salt 16 bytes || iv 12 bytes || ciphertext || 16-byte GCM tag)',
  errors: {
    emptyText: 'Enter text to encrypt.',
    shortPassphrase: 'Use a passphrase of at least 4 characters.',
  },
};
mkdirSync('tests/fixtures/examples/encrypt-text', { recursive: true });
writeFileSync('tests/fixtures/examples/encrypt-text/cases.json', `${JSON.stringify(cases, null, 2)}\n`);
console.log('wrote tests/fixtures/examples/encrypt-text/cases.json');
console.log(JSON.stringify(cases, null, 2));
console.log('ALL PROBE ASSERTIONS PASSED');
