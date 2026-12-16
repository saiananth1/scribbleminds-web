// Verbatim port of the jwt-decoder processor from
// src/tools/suite/dev-suite.ts:
//   - decodeBase64 helper (lines 12-19): trim, swap -_ back to +/, re-pad
//     to a multiple of four, atob, then TextDecoder UTF-8.
//   - jwt-decoder branch (lines 179-195): trim the whole input, split on
//     '.', refuse fewer than 2 parts, JSON.parse the decoded header and
//     payload, read payload.exp / header.alg for the meta line, and return
//     JSON.stringify({ header, payload, signaturePresent }, null, 2).
// There is NO signature verification anywhere in the branch: the third
// segment is never decoded, only Boolean(parts[2]) is reported.
// Node's global atob/TextDecoder follow the same WHATWG algorithms as the
// browser, so the outputs below match the page.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function decodeBase64(b64) {
  const norm = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function decodeJwt(input) {
  const parts = input.trim().split('.');
  if (parts.length < 2) throw new Error('Enter a JWT token with header.payload.signature segments.');
  try {
    const header = JSON.parse(decodeBase64(parts[0]));
    const payload = JSON.parse(decodeBase64(parts[1]));
    const exp = typeof payload.exp === 'number' ? new Date(payload.exp * 1000).toISOString() : 'None';
    const expired = typeof payload.exp === 'number' ? Date.now() > payload.exp * 1000 : false;
    return {
      meta: `alg: ${header.alg ?? 'unknown'} · exp: ${exp}${expired ? ' (EXPIRED)' : ''}`,
      text: JSON.stringify({ header, payload, signaturePresent: Boolean(parts[2]) }, null, 2),
      format: 'json',
    };
  } catch {
    throw new Error('Could not decode JWT header/payload JSON.');
  }
}

// Tokens are crafted here, never copied: base64url segments from Node Buffer.
const b64url = (text) => Buffer.from(text, 'utf8').toString('base64url');
const b64json = (value) => b64url(JSON.stringify(value));

const HEADER = { alg: 'HS256', typ: 'JWT' };
const SIGNATURE = b64url('dummy-signature-bytes');
const headerSeg = b64json(HEADER);

const WORKED_PAYLOAD = {
  sub: 'user-1042',
  name: 'Anaïs 🚀',
  role: 'editor',
  iat: 1715692800,
  exp: 1715779200,
};
const payloadSeg = b64json(WORKED_PAYLOAD);
const WORKED_TOKEN = `${headerSeg}.${payloadSeg}.${SIGNATURE}`;

// Frozen date rendering from the code: new Date(1715779200 * 1000).toISOString()
assert.equal(new Date(1715779200 * 1000).toISOString(), '2024-05-15T13:20:00.000Z');
assert.equal(new Date(4102444800 * 1000).toISOString(), '2100-01-01T00:00:00.000Z');

const EARLY_ERROR = 'Enter a JWT token with header.payload.signature segments.';
const DECODE_ERROR = 'Could not decode JWT header/payload JSON.';
const WORKED_META = 'alg: HS256 · exp: 2024-05-15T13:20:00.000Z (EXPIRED)';

function expectedText(header, payload, signaturePresent) {
  return JSON.stringify({ header, payload, signaturePresent }, null, 2);
}

function ok(name, input, meta, text) {
  const result = decodeJwt(input);
  assert.equal(result.meta, meta, `${name}: meta`);
  assert.equal(result.text, text, `${name}: text`);
  assert.equal(result.format, 'json', `${name}: format`);
  return { name, input, expectedMeta: meta, expectedText: text };
}

function refuse(name, input, error) {
  assert.throws(
    () => decodeJwt(input),
    (err) => err instanceof Error && err.message === error,
    `${name}: error`,
  );
  return { name, input, error };
}

const worked = ok('worked-example', WORKED_TOKEN, WORKED_META, expectedText(HEADER, WORKED_PAYLOAD, true));

const futurePayload = { sub: 'user-1042', name: 'Jane Doe', iat: 1715779200, exp: 4102444800 };
const noExpPayload = { sub: 'user-1042', name: 'Jane Doe', iat: 1715779200 };
const unicodePayload = { sub: 'user-7', name: 'José 🚀 café — Anaïs' };
const noAlgHeader = { typ: 'JWT' };

const cases = [
  worked,
  ok(
    'future-exp-not-expired',
    `${headerSeg}.${b64json(futurePayload)}.${SIGNATURE}`,
    'alg: HS256 · exp: 2100-01-01T00:00:00.000Z',
    expectedText(HEADER, futurePayload, true),
  ),
  ok(
    'missing-exp-claim',
    `${headerSeg}.${b64json(noExpPayload)}.${SIGNATURE}`,
    'alg: HS256 · exp: None',
    expectedText(HEADER, noExpPayload, true),
  ),
  ok(
    'exp-as-string-is-not-a-date',
    `${headerSeg}.${b64json({ sub: 'user-1042', exp: '4102444800' })}.${SIGNATURE}`,
    'alg: HS256 · exp: None',
    expectedText(HEADER, { sub: 'user-1042', exp: '4102444800' }, true),
  ),
  // Only two segments: parts.length is 2, so the early refusal does not fire
  // and signaturePresent is Boolean(undefined) === false.
  ok(
    'missing-signature-part-two-segments',
    `${headerSeg}.${payloadSeg}`,
    WORKED_META,
    expectedText(HEADER, WORKED_PAYLOAD, false),
  ),
  // Trailing dot: parts[2] is '' which is falsy.
  ok(
    'empty-signature-part',
    `${WORKED_TOKEN.slice(0, WORKED_TOKEN.lastIndexOf('.') + 1)}`,
    WORKED_META,
    expectedText(HEADER, WORKED_PAYLOAD, false),
  ),
  // Four segments: parts[2] is truthy, the fourth segment is ignored entirely.
  ok(
    'four-parts-extra-segment-ignored',
    `${WORKED_TOKEN}.extra`,
    WORKED_META,
    expectedText(HEADER, WORKED_PAYLOAD, true),
  ),
  // The signature segment is never decoded, so even characters outside the
  // base64url alphabet pass through untouched.
  ok(
    'garbage-signature-never-decoded',
    `${headerSeg}.${payloadSeg}.!!!not-base64!!!`,
    WORKED_META,
    expectedText(HEADER, WORKED_PAYLOAD, true),
  ),
  ok(
    'whitespace-padded-token',
    ` \n\t${WORKED_TOKEN} \n`,
    WORKED_META,
    expectedText(HEADER, WORKED_PAYLOAD, true),
  ),
  ok(
    'unicode-payload-utf8',
    `${headerSeg}.${b64json(unicodePayload)}.${SIGNATURE}`,
    'alg: HS256 · exp: None',
    expectedText(HEADER, unicodePayload, true),
  ),
  ok(
    'header-without-alg',
    `${b64json(noAlgHeader)}.${b64json({ sub: 'user-1042' })}.${SIGNATURE}`,
    'alg: unknown · exp: None',
    expectedText(noAlgHeader, { sub: 'user-1042' }, true),
  ),
];

const refusals = [
  refuse('empty-input', '', EARLY_ERROR),
  refuse('whitespace-only-input', '  \n\t ', EARLY_ERROR),
  refuse('single-segment-no-dot', 'abc123', EARLY_ERROR),
  refuse('bad-base64-payload', `${headerSeg}.!!!.${SIGNATURE}`, DECODE_ERROR),
  refuse('bad-base64-header', `!!!.${payloadSeg}.${SIGNATURE}`, DECODE_ERROR),
  refuse('payload-not-json', `${headerSeg}.${b64url('not json {')}.${SIGNATURE}`, DECODE_ERROR),
  refuse('header-not-json', `${b64url('not json {')}.${payloadSeg}.${SIGNATURE}`, DECODE_ERROR),
  // JSON.parse('null') succeeds, then reading payload.exp throws inside the
  // try block and is reported as the generic decode failure.
  refuse('payload-json-null', `${headerSeg}.${b64url('null')}.${SIGNATURE}`, DECODE_ERROR),
  refuse('header-json-null', `${b64url('null')}.${payloadSeg}.${SIGNATURE}`, DECODE_ERROR),
];

const fixture = {
  worked: {
    ...worked,
    headerSegment: headerSeg,
    payloadSegment: payloadSeg,
    signatureSegment: SIGNATURE,
  },
  earlyError: EARLY_ERROR,
  decodeError: DECODE_ERROR,
  cases,
  refusals,
};

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/jwt-decoder/cases.json', import.meta.url));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(fixture, null, 2)}\n`);

console.log(`worked token: ${WORKED_TOKEN}`);
console.log(`worked meta:  ${worked.expectedMeta}`);
console.log(`worked text:\n${worked.expectedText}`);
console.log(`wrote ${outPath} (${cases.length} success cases, ${refusals.length} refusals)`);
