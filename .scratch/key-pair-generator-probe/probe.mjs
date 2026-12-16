// Throwaway probe for key-pair-generator (src/tools/suite/dev-extras.ts:180-197).
// Generates fresh ECDSA P-256 keys with Node WebCrypto purely to verify output
// SHAPES (headers, JWK property sets, DER lengths). Keys are random per run,
// are never printed, and are never written to fixtures. cases.json records
// shape expectations only - no key material of any kind.
import { webcrypto } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { subtle } = webcrypto;

// --- Format assembly ported from dev-extras.ts:3-7 and :29-33 (verbatim logic;
// Buffer.from(bin, 'binary') is the Node equivalent of the browser btoa(bin)).
function b64EncodeBytes(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return Buffer.from(bin, 'binary').toString('base64');
}

function pem(label, der) {
  const b64 = b64EncodeBytes(new Uint8Array(der));
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

// --- Generation + assembly ported from dev-extras.ts:180-197.
async function generateOnce() {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwkPub = await subtle.exportKey('jwk', kp.publicKey);
  const jwkPriv = await subtle.exportKey('jwk', kp.privateKey);
  const spki = await subtle.exportKey('spki', kp.publicKey).catch(() => null);
  const text = [
    'ECDSA P-256 key pair (sign/verify)',
    '',
    'Public (JWK):',
    JSON.stringify(jwkPub),
    '',
    'Private (JWK) \u2014 keep secret:',
    JSON.stringify(jwkPriv),
    '',
    ...(spki ? ['Public (PEM SPKI):', pem('PUBLIC KEY', spki)] : []),
  ].join('\n');
  return { kp, jwkPub, jwkPriv, spki, text, meta: 'ECDSA P-256 key pair generated in this tab.' };
}

function assert(cond, message) {
  if (!cond) throw new Error(`PROBE FAIL: ${message}`);
}

function b64urlBytes(value) {
  return Buffer.from(value, 'base64url').length;
}

const EXPECTED_META = 'ECDSA P-256 key pair generated in this tab.';
// SPKI (RFC 5280) for an EC P-256 public key: SEQUENCE wrapping id-ecPublicKey
// + prime256v1 OIDs, BIT STRING holding the 65-byte uncompressed point (0x04 || x || y).
const EXPECTED_SPKI_PREFIX_HEX = '3059301306072a8648ce3d020106082a8648ce3d03010703420004';
const EXPECTED_SPKI_BYTES = 91; // 27-byte DER prefix (incl. 0x04) + 32-byte x + 32-byte y

const first = await generateOnce();
const second = await generateOnce();

// Meta + text skeleton (dev-extras.ts:186-195).
assert(first.meta === EXPECTED_META, 'meta verbatim');
const lines = first.text.split('\n');
assert(lines[0] === 'ECDSA P-256 key pair (sign/verify)', 'line 0 heading');
assert(lines[1] === '' && lines[2] === 'Public (JWK):', 'public JWK label');
assert(lines[4] === '' && lines[5] === 'Private (JWK) \u2014 keep secret:', 'private JWK label');
assert(first.spki, 'spki export succeeded in Node WebCrypto');
assert(lines[7] === '' && lines[8] === 'Public (PEM SPKI):', 'PEM label');
assert(lines[9] === '-----BEGIN PUBLIC KEY-----', 'PEM BEGIN line');
assert(lines.at(-1) === '-----END PUBLIC KEY-----', 'PEM END line (no trailing newline)');
assert(!first.text.endsWith('\n'), 'no trailing newline after END line');

// JWK shapes (dev-extras.ts:182-183): EC P-256 public x/y, private adds d.
for (const [name, jwk] of [['public', first.jwkPub], ['private', first.jwkPriv]]) {
  assert(jwk.kty === 'EC', `${name} JWK kty`);
  assert(jwk.crv === 'P-256', `${name} JWK crv`);
  assert(typeof jwk.x === 'string' && b64urlBytes(jwk.x) === 32, `${name} JWK x is 32 bytes`);
  assert(typeof jwk.y === 'string' && b64urlBytes(jwk.y) === 32, `${name} JWK y is 32 bytes`);
}
assert(!('d' in first.jwkPub), 'public JWK has no d');
assert(typeof first.jwkPriv.d === 'string' && b64urlBytes(first.jwkPriv.d) === 32, 'private JWK d is 32 bytes');
assert(first.jwkPriv.x === first.jwkPub.x && first.jwkPriv.y === first.jwkPub.y, 'private JWK x/y match public JWK x/y');
assert(first.kp.privateKey.extractable === true && first.kp.publicKey.extractable === true, 'keys extractable (dev-extras.ts:181 true)');
assert(JSON.stringify(first.kp.privateKey.usages) === '["sign"]', 'private usages');
assert(JSON.stringify(first.kp.publicKey.usages) === '["verify"]', 'public usages');
assert(first.kp.privateKey.algorithm.name === 'ECDSA' && first.kp.privateKey.algorithm.namedCurve === 'P-256', 'algorithm P-256');

// PEM/SPKI shape (pem() at dev-extras.ts:29-33).
const spkiBytes = new Uint8Array(first.spki);
assert(spkiBytes.byteLength === EXPECTED_SPKI_BYTES, `spki is ${EXPECTED_SPKI_BYTES} bytes (got ${spkiBytes.byteLength})`);
const spkiHex = Buffer.from(spkiBytes).toString('hex');
assert(spkiHex.startsWith(EXPECTED_SPKI_PREFIX_HEX), 'spki DER prefix (algorithm OIDs + uncompressed point marker)');
const pemBodyLines = lines.slice(10, -1);
assert(pemBodyLines.length === 2, 'PEM body is 2 lines for 91 DER bytes');
assert(pemBodyLines[0].length === 64 && pemBodyLines[1].length === 60, 'PEM body wraps at 64 chars (64 + 60)');
const decoded = Buffer.from(pemBodyLines.join(''), 'base64');
assert(decoded.length === EXPECTED_SPKI_BYTES, 'PEM body decodes to 91 bytes');
assert(decoded.toString('hex') === spkiHex, 'PEM body decodes back to the exact SPKI DER');

// Description-vs-code (registry.ts:3967 claims Ed25519/RSA/ECDSA x OpenSSH/PEM/JWK):
// this branch generates ECDSA only, no OpenSSH line and no private PEM exists.
for (const absent of ['Ed25519', 'RSA', 'ssh-ed25519', 'ecdsa-sha2-nistp256', 'BEGIN PRIVATE KEY', 'BEGIN OPENSSH PRIVATE KEY', 'ssh-rsa']) {
  assert(!first.text.includes(absent), `absent from output: ${absent}`);
}

// Fresh keys per run (generateKey at dev-extras.ts:181, no seed/input).
assert(first.text !== second.text, 'two runs produce different text');
assert(first.jwkPriv.d !== second.jwkPriv.d, 'two runs produce different private d');
assert(first.jwkPub.x !== second.jwkPub.x, 'two runs produce different public x');

// Pair sanity in-probe only: the private key signs and the public key verifies.
const data = new TextEncoder().encode('probe-shape-check');
const signature = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, first.kp.privateKey, data);
assert(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, first.kp.publicKey, signature, data), 'sign/verify round-trip');

// Shape-only fixture. No key material written anywhere below.
const cases = {
  label:
    'Throwaway probe keys only: shape expectations, no key material. Keys generated by the probe are random per run and exist only to verify shapes; do not reuse generated private keys as fixtures for any real system, and never commit a generated private key.',
  tool: 'key-pair-generator',
  route: '/developer-tools/key-pair-generator/',
  cases: [
    {
      name: 'single run produces one ECDSA P-256 pair as JWK (public+private) and PEM SPKI public only',
      input: {},
      expected: {
        meta: EXPECTED_META,
        format: 'code',
        algorithm: { name: 'ECDSA', namedCurve: 'P-256', extractable: true, privateUsages: ['sign'], publicUsages: ['verify'] },
        textFirstLine: 'ECDSA P-256 key pair (sign/verify)',
        sectionLabels: ['Public (JWK):', 'Private (JWK) \u2014 keep secret:', 'Public (PEM SPKI):'],
        publicJwk: {
          kty: 'EC',
          crv: 'P-256',
          requiredKeys: ['kty', 'crv', 'x', 'y'],
          forbiddenKeys: ['d'],
          decodedByteLengths: { x: 32, y: 32 },
        },
        privateJwk: {
          kty: 'EC',
          crv: 'P-256',
          requiredKeys: ['kty', 'crv', 'x', 'y', 'd'],
          decodedByteLengths: { x: 32, y: 32, d: 32 },
        },
        pemPublic: {
          begin: '-----BEGIN PUBLIC KEY-----',
          end: '-----END PUBLIC KEY-----',
          wrapChars: 64,
          bodyLineLengths: [64, 60],
          decodedBytes: EXPECTED_SPKI_BYTES,
          derHexPrefix: EXPECTED_SPKI_PREFIX_HEX,
        },
        absent: ['Ed25519', 'RSA', 'ssh-ed25519', 'ecdsa-sha2-nistp256', 'BEGIN PRIVATE KEY', 'BEGIN OPENSSH PRIVATE KEY'],
      },
    },
    {
      name: 'running again generates a fresh pair (output differs)',
      input: {},
      expected: { meta: EXPECTED_META, secondRunDiffers: true },
    },
  ],
};

const here = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(here, '../../tests/fixtures/examples/key-pair-generator/cases.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(cases, null, 2)}\n`);

console.log(JSON.stringify({
  meta: first.meta,
  spkiBytes: spkiBytes.byteLength,
  spkiHexPrefix: spkiHex.slice(0, EXPECTED_SPKI_PREFIX_HEX.length),
  pemBodyLineLengths: pemBodyLines.map((line) => line.length),
  publicJwkKeys: Object.keys(first.jwkPub).sort(),
  privateJwkKeys: Object.keys(first.jwkPriv).sort(),
  xBytes: b64urlBytes(first.jwkPub.x),
  yBytes: b64urlBytes(first.jwkPub.y),
  dBytes: b64urlBytes(first.jwkPriv.d),
  secondRunDiffers: first.text !== second.text,
  signVerifyRoundtrip: true,
  fixturesWritten: outPath,
}, null, 2));
