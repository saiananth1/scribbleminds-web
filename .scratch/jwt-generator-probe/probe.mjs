// Probe for jwt-generator landing fixture.
// Mirrors src/tools/suite/dev-suite.ts exactly:
//  - encodeBase64(text, urlSafe): TextEncoder UTF-8 bytes, btoa, then for
//    urlSafe replace + -> -, / -> _, and strip trailing = (lines 4-10)
//  - jwt-generator branch (lines 583-601):
//      secret = String(values.secret || ''); if (!secret) throw
//        'Enter an HS256 signing secret.'
//      payloadObj = JSON.parse(input || '{}'); catch -> 'Payload must be valid JSON.'
//      headerB64 = encodeBase64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), true)
//      payloadB64 = encodeBase64(JSON.stringify(payloadObj), true)
//      signingInput = `${headerB64}.${payloadB64}`
//      key = subtle.importKey('raw', TextEncoder(secret),
//        { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
//      sig = subtle.sign('HMAC', key, TextEncoder(signingInput))
//      sigB64 = btoa(signature bytes) with +/ -> -_, trailing = stripped
//      return { meta: 'Signed HS256 JWT locally.', text: `${signingInput}.${sigB64}` }
// Equivalence: Node's global crypto.subtle is WebCrypto, identical to the
// browser API used by the processor. The signing secret below is passed to
// subtle.importKey as its UTF-8 bytes via TextEncoder, exactly as coded.
// Independent cross-check: node:crypto createHmac('sha256', secret) over the
// same ASCII signing input, digested as base64url, must equal the WebCrypto
// signature segment. No iat/exp is injected by the code: the fixed iat/exp
// below are ordinary claims written in the fixture payload itself, so the
// output is deterministic with no clock involved.
// Header key order is the coded object order { alg, typ }; payload key order
// is JSON.parse insertion order as re-emitted by JSON.stringify(payloadObj)
// (compact, no spacing) — the spaced-input case below proves whitespace in
// the entered JSON does not survive into the segment.
// The secret below is a throwaway fixture value, not a real secret. It is
// kept only in this probe and in tests/jwt-generator-landing.spec.ts; it is
// not written to cases.json and not quoted in the landing copy.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';

const SECRET = 'probe-throwaway-secret-7';
const PAYLOAD_INPUT = '{"sub":"user_123","role":"editor","iat":1700000000,"exp":1893456000}';
const PAYLOAD_INPUT_SPACED = '{\n  "sub": "user_123",\n  "role": "editor",\n  "iat": 1700000000,\n  "exp": 1893456000\n}';

function encodeBase64(text, urlSafe) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

// Verbatim mirror of the jwt-generator branch in dev-suite.ts.
async function signMirror(input, secretValue) {
  const secret = String(secretValue || '');
  if (!secret) throw new Error('Enter an HS256 signing secret.');
  let payloadObj;
  try {
    payloadObj = JSON.parse(input || '{}');
  } catch {
    throw new Error('Payload must be valid JSON.');
  }
  const headerB64 = encodeBase64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), true);
  const payloadB64 = encodeBase64(JSON.stringify(payloadObj), true);
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput)));
  let bin = '';
  for (const b of sig) bin += String.fromCharCode(b);
  const sigB64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { meta: 'Signed HS256 JWT locally.', text: `${signingInput}.${sigB64}`, headerB64, payloadB64, sigB64, signingInput, payloadObj, headerJson: JSON.stringify({ alg: 'HS256', typ: 'JWT' }), payloadJson: JSON.stringify(payloadObj) };
}

async function outcome(label, fn) {
  try {
    const r = await fn();
    console.log(`${label}: OK text=${JSON.stringify(r.text)} meta=${JSON.stringify(r.meta)}`);
    return { ok: true, ...r };
  } catch (e) {
    console.log(`${label}: ERROR ${JSON.stringify(e.message)}`);
    return { ok: false, error: e.message };
  }
}

const good = await outcome('fixed payload + throwaway secret', () => signMirror(PAYLOAD_INPUT, SECRET));
if (!good.ok) throw new Error('probe failed at main case');
const [headerSegment, payloadSegment, signatureSegment] = good.text.split('.');
console.log(`headerJson=${good.headerJson}`);
console.log(`headerSegment=${headerSegment}`);
console.log(`payloadJson=${good.payloadJson}`);
console.log(`payloadSegment=${payloadSegment}`);
console.log(`signingInput=${good.signingInput}`);
console.log(`signatureSegment=${signatureSegment} len=${signatureSegment.length}`);
console.log(`token=${good.text}`);

// Independent verification with node:crypto (not WebCrypto).
const expectedSig = createHmac('sha256', SECRET).update(good.signingInput, 'utf8').digest('base64url');
console.log(`nodeCryptoSig=${expectedSig}`);
console.log(`webcryptoEqualsNodeCrypto=${expectedSig === signatureSegment}`);
const sigBytesEqual = timingSafeEqual(Buffer.from(signatureSegment, 'base64url'), Buffer.from(expectedSig, 'base64url'));
console.log(`timingSafeEqualBytes=${sigBytesEqual}`);
if (expectedSig !== signatureSegment || !sigBytesEqual) throw new Error('independent HMAC verification failed');

// Decode segments back independently.
const decodedHeader = JSON.parse(Buffer.from(headerSegment, 'base64url').toString('utf8'));
const decodedPayload = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8'));
console.log(`decodedHeader=${JSON.stringify(decodedHeader)}`);
console.log(`decodedPayload=${JSON.stringify(decodedPayload)}`);

// Spaced/pretty input must produce the identical token (parse + compact stringify).
const spaced = await outcome('spaced payload input', () => signMirror(PAYLOAD_INPUT_SPACED, SECRET));
console.log(`spacedEqualsCompact=${spaced.ok && spaced.text === good.text}`);

// Empty payload input -> JSON.parse('{}') -> payload segment for {}.
const emptyPayload = await outcome('empty payload input', () => signMirror('', SECRET));
if (emptyPayload.ok) console.log(`emptyPayloadSegment=${emptyPayload.payloadB64} text=${emptyPayload.text}`);

// Non-object JSON is not rejected by the branch (no object check in code).
const nonObject = await outcome('non-object JSON payload (123)', () => signMirror('123', SECRET));
if (nonObject.ok) console.log(`nonObjectPayloadSegment=${nonObject.payloadB64}`);

// Refusals, verbatim.
const emptySecret = await outcome('empty secret', () => signMirror(PAYLOAD_INPUT, ''));
const invalidJson = await outcome('invalid JSON payload', () => signMirror('{"sub":', SECRET));
const bothBad = await outcome('empty secret + invalid JSON (secret checked first)', () => signMirror('{"sub":', ''));

const cases = {
  payloadInput: PAYLOAD_INPUT,
  payloadInputSpaced: PAYLOAD_INPUT_SPACED,
  payloadObject: good.payloadObj,
  payloadJsonCompact: good.payloadJson,
  headerJson: good.headerJson,
  headerSegment,
  payloadSegment,
  signingInput: good.signingInput,
  signatureSegment,
  signaturePrefix: signatureSegment.slice(0, 16),
  signatureLength: signatureSegment.length,
  token: good.text,
  meta: good.meta,
  decodedHeader,
  decodedPayload,
  spacedInputYieldsSameToken: spaced.ok && spaced.text === good.text,
  emptyPayload: emptyPayload.ok ? { payloadJson: emptyPayload.payloadJson, payloadSegment: emptyPayload.payloadB64, token: emptyPayload.text } : null,
  nonObjectPayload123: nonObject.ok ? { payloadJson: nonObject.payloadJson, payloadSegment: nonObject.payloadB64, token: nonObject.text } : null,
  errors: {
    emptySecret: emptySecret.ok ? null : emptySecret.error,
    invalidJson: invalidJson.ok ? null : invalidJson.error,
    emptySecretBeforeInvalidJson: bothBad.ok ? null : bothBad.error,
  },
};

mkdirSync(new URL('../../tests/fixtures/examples/jwt-generator/', import.meta.url), { recursive: true });
const outPath = new URL('../../tests/fixtures/examples/jwt-generator/cases.json', import.meta.url);
writeFileSync(outPath, `${JSON.stringify(cases, null, 2)}\n`);
console.log(`wrote ${outPath.pathname}`);
console.log(JSON.stringify(cases, null, 2));
