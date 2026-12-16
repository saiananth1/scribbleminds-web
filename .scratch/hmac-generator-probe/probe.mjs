// Independent verification probe for the hmac-generator landing guide.
//
// Mirrored logic: a byte-for-byte replica of the processor branch in
// src/tools/suite/dev-suite.ts (slug === 'hmac-generator'):
//   const secret = String(values.secret || '');
//   if (!secret) throw new Error('Enter a signing secret.');
//   const alg = String(values.algorithm || 'SHA-256');
//   const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: alg }, false, ['sign']);
//   const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)));
//   const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
//   let bin = ''; for (const b of sig) bin += String.fromCharCode(b);
//   return { meta: `HMAC-${alg}`, text: `Hex:    ${hex}\nBase64: ${btoa(bin)}` };
//
// Independent reference: Node crypto.createHmac (same HMAC algorithm spec,
// RFC 2104 construction with SHA-256 / SHA-512). The digests must match
// byte-for-byte between the WebCrypto-mirrored path and createHmac.
//
// All keys/messages below are throwaway probe values only; no real secret
// is used. Fixture output is written to
// tests/fixtures/examples/hmac-generator/cases.json.
import { createHmac } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const subtle = globalThis.crypto?.subtle;
if (!subtle) throw new Error('Node global WebCrypto (crypto.subtle) is unavailable; run with Node >= 19.');

// --- Mirrored processor branch (verbatim logic, btoa via Buffer equivalent) ---
async function mirrored(input, values) {
  const secret = String(values.secret || '');
  if (!secret) throw new Error('Enter a signing secret.');
  const alg = String(values.algorithm || 'SHA-256');
  const key = await subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: alg }, false, ['sign']);
  const sig = new Uint8Array(await subtle.sign('HMAC', key, new TextEncoder().encode(input)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  let bin = '';
  for (const b of sig) bin += String.fromCharCode(b);
  // btoa works on latin1 strings; Buffer.from(bin,'latin1') is the Node equivalent.
  const base64 = Buffer.from(bin, 'latin1').toString('base64');
  return { meta: `HMAC-${alg}`, text: `Hex:    ${hex}\nBase64: ${base64}`, hex, base64, bytes: sig };
}

// --- Independent reference: Node crypto.createHmac ---
function reference(message, secret, alg) {
  const nodeAlg = alg === 'SHA-256' ? 'sha256' : 'sha512';
  const digest = createHmac(nodeAlg, Buffer.from(secret, 'utf8')).update(Buffer.from(message, 'utf8')).digest();
  const hex = digest.toString('hex');
  const base64 = digest.toString('base64');
  return { meta: `HMAC-${alg}`, text: `Hex:    ${hex}\nBase64: ${base64}`, hex, base64, bytes: new Uint8Array(digest) };
}

const CASE_INPUTS = [
  {
    id: 'sha256-worked',
    algorithm: 'SHA-256',
    message: '{"event":"invoice.paid","amount":2900}',
    secret: 'probe-throwaway-key-7',
  },
  {
    id: 'sha512-worked',
    algorithm: 'SHA-512',
    message: '{"event":"invoice.paid","amount":2900}',
    secret: 'probe-throwaway-key-7',
  },
  {
    id: 'sha256-unicode',
    algorithm: 'SHA-256',
    message: 'Café — ünïcödé 🚀 payload',
    secret: 'päss-🔑-throwaway',
  },
  {
    id: 'sha512-unicode',
    algorithm: 'SHA-512',
    message: 'Café — ünïcödé 🚀 payload',
    secret: 'päss-🔑-throwaway',
  },
  {
    id: 'sha256-empty-message',
    algorithm: 'SHA-256',
    message: '',
    secret: 'probe-throwaway-key-7',
  },
  {
    id: 'sha512-empty-message',
    algorithm: 'SHA-512',
    message: '',
    secret: 'probe-throwaway-key-7',
  },
];

const cases = [];
for (const c of CASE_INPUTS) {
  const m = await mirrored(c.message, { secret: c.secret, algorithm: c.algorithm });
  const r = reference(c.message, c.secret, c.algorithm);
  const sameBytes = m.bytes.length === r.bytes.length && m.bytes.every((b, i) => b === r.bytes[i]);
  if (!sameBytes) throw new Error(`${c.id}: mirrored bytes != createHmac bytes`);
  if (m.hex !== r.hex || m.base64 !== r.base64 || m.text !== r.text || m.meta !== r.meta) {
    throw new Error(`${c.id}: mirrored formatting != reference formatting`);
  }
  cases.push({
    id: c.id,
    algorithm: c.algorithm,
    message: c.message,
    secret: c.secret,
    messageUtf8Bytes: Buffer.byteLength(c.message, 'utf8'),
    secretUtf8Bytes: Buffer.byteLength(c.secret, 'utf8'),
    digestBytes: m.bytes.length,
    hexLength: m.hex.length,
    hex: m.hex,
    base64: m.base64,
    text: m.text,
    meta: m.meta,
  });
  console.log(`${c.id} (${c.algorithm}) msgBytes=${Buffer.byteLength(c.message, 'utf8')} digestBytes=${m.bytes.length} hex=${m.hex.slice(0, 16)}… base64=${m.base64.slice(0, 16)}… OK`);
}

// Empty-secret refusal, mirrored verbatim.
let emptySecretError = null;
try {
  await mirrored('anything', { secret: '', algorithm: 'SHA-256' });
} catch (err) {
  emptySecretError = err.message;
}
if (emptySecretError !== 'Enter a signing secret.') {
  throw new Error(`empty secret: expected "Enter a signing secret.", got ${JSON.stringify(emptySecretError)}`);
}
console.log(`empty-secret refusal OK: ${JSON.stringify(emptySecretError)}`);

// Empty message is allowed by the branch (no empty-input check before sign).
const emptyMsg = cases.find((c) => c.id === 'sha256-empty-message');
if (!emptyMsg || emptyMsg.message !== '') throw new Error('empty-message case missing');

const fixture = {
  cases,
  errors: { emptySecret: 'Enter a signing secret.' },
  equivalence:
    'Mirrored WebCrypto path (subtle.importKey raw + subtle.sign HMAC, UTF-8 TextEncoder, hex lowercase / standard Base64 formatting copied from src/tools/suite/dev-suite.ts) matched Node crypto.createHmac byte-for-byte for every case; both implement the same RFC 2104 HMAC algorithm spec with SHA-256 / SHA-512.',
};

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'fixtures', 'examples', 'hmac-generator');
await mkdir(outDir, { recursive: true });
const outPath = path.join(outDir, 'cases.json');
await writeFile(outPath, JSON.stringify(fixture, null, 2) + '\n', 'utf8');
console.log(`wrote ${outPath} (${cases.length} cases)`);
