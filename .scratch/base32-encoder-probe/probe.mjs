// Probe replicating the base32-encoder branch of src/tools/suite/dev-suite.ts
// (lines 409-434) verbatim, to verify every claim in the landing guide:
//   alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567' (standard, not base32hex)
//   encode: TextEncoder UTF-8 bytes -> 5-bit groups -> '=' pad to multiple of 8
//   decode: input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, ''),
//           then 5-bit accumulation, TextDecoder (non-fatal) on the bytes;
//           invalid char throws `Invalid Base32 character: ${ch}`
// State equivalence: this is a line-for-line JS replica of that branch using
// the same TextEncoder/TextDecoder globals Node provides, so outputs below
// are the processor's outputs for the same inputs. Cross-check: the RFC 4648
// test vectors for "", "f", "fo", "foo", "foob", "fooba", "foobar" (fetched
// from rfc-editor.org/info/rfc4648 during research) agree with this replica.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function encodeB32(input) {
  const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const data = new TextEncoder().encode(input);
  let bits = 0; let val = 0; let out = '';
  for (const byte of data) {
    val = (val << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += ALPH[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPH[(val << (5 - bits)) & 31];
  while (out.length % 8 !== 0) out += '=';
  return out;
}

function decodeB32(input) {
  const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0; let val = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = ALPH.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid Base32 character: ${ch}`);
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

const show = (label, v) => console.log(label, JSON.stringify(v));

// Exploratory dump first (so exact values land in the log before assertions).
const encodeCases = [
  ['empty', ''],
  ['f', 'f'],
  ['fo', 'fo'],
  ['foo', 'foo'],
  ['foob', 'foob'],
  ['fooba', 'fooba'],
  ['foobar', 'foobar'],
  ['Hello', 'Hello'],
  ['Hello!', 'Hello!'],
  ['Hi', 'Hi'],
  ['single space', ' '],
  ['Scribbleminds fixture', 'Scribbleminds'],
  ['e-acute U+00E9', 'é'],
  ['euro sign', '€'],
  ['cafe with e-acute', 'café'],
  ['grinning face U+1F600', '\u{1F600}'],
  ['a newline b', 'a\nb'],
];

const decodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['f padded', 'MY======'],
  ['f missing padding', 'MY'],
  ['f lowercase padded', 'my======'],
  ['f lowercase unpadded', 'my'],
  ['fo padded', 'MZXQ===='],
  ['fo missing padding', 'MZXQ'],
  ['foo padded', 'MZXW6==='],
  ['foob', 'MZXW6YQ='],
  ['fooba unpadded 8 chars', 'MZXW6YTB'],
  ['foobar', 'MZXW6YTBOI======'],
  ['Hello! encoded', encodeB32('Hello!')],
  ['whitespace inside unpadded', 'MZ XQ'],
  ['tab inside unpadded', 'MZ\tXQ'],
  ['newline inside padded-at-end', 'MZ\nXQ===='],
  ['space before padding', 'MY ======'],
  ['excess trailing padding', 'MY=========='],
  ['short padding MY=', 'MY='],
  ['padding only', '========'],
  ['single char M', 'M'],
  ['three chars MZX', 'MZX'],
  ['non-zero pad bits MZ', 'MZ======'],
  ['invalid UTF-8 byte via 74', '74'],
  ['unpadded with surrounding spaces', '  MY  '],
  ['padded with leading space', ' MY======'],
  ['six chars MZXW6Y (invalid canonical length)', 'MZXW6Y'],
];

const refusalCases = [
  ['digit 1', 'M1======'],
  ['digit 0', 'M0'],
  ['digit 8 lowercase input', 'm8'],
  ['digit 9', 'M9'],
  ['bang', 'MY!'],
  ['hyphen', 'MY-'],
  ['padded with trailing space', 'MY====== '],
  ['padded both sides spaced', ' MY====== '],
  ['two padded values concatenated', 'MY======MY======'],
];

console.log('ENCODE:');
for (const [n, i] of encodeCases) show(`  ${n} ${JSON.stringify(i)} ->`, encodeB32(i));
console.log('\nDECODE:');
for (const [n, i] of decodeCases) {
  let out; try { out = decodeB32(i); } catch (e) { out = `ERROR: ${e.message}`; }
  show(`  ${n} ${JSON.stringify(i)} ->`, out);
}
console.log('\nREFUSALS:');
for (const [n, i] of refusalCases) {
  let out; try { out = decodeB32(i); } catch (e) { out = `ERROR: ${JSON.stringify(e.message)}`; }
  if (typeof out === 'string' && !out.startsWith('ERROR')) out = `NO-ERROR -> ${JSON.stringify(out)}`;
  show(`  ${n} ${JSON.stringify(i)} ->`, out);
}
console.log('\nEXTRA:');
show('  UTF-8 bytes of e-acute', [...new TextEncoder().encode('é')]);
show('  UTF-8 bytes of euro', [...new TextEncoder().encode('€')]);
show('  UTF-8 bytes of emoji', [...new TextEncoder().encode('\u{1F600}')]);
show('  UTF-8 bytes of Hello!', [...new TextEncoder().encode('Hello!')]);
const long = 'Base32 round trip! '.repeat(20);
show('  long (400 chars) round trip ok?', decodeB32(encodeB32(long)) === long);
show('  long encoded length', encodeB32(long).length);
show('  decode 74 bytes via TextDecoder', [...new TextDecoder().decode(new Uint8Array([0xff]))]);
show('  chars CO====== decodes to', (() => { try { return decodeB32('CO======'); } catch (e) { return e.message; } })());

// Assertions pinning the exact facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
// RFC 4648 section 10 vectors (fetched page agrees; code agrees).
assert(encodeB32('') === '', '"" -> ""');
assert(encodeB32('f') === 'MY======', 'f -> MY======');
assert(encodeB32('fo') === 'MZXQ====', 'fo -> MZXQ====');
assert(encodeB32('foo') === 'MZXW6===', 'foo -> MZXW6===');
assert(encodeB32('foob') === 'MZXW6YQ=', 'foob -> MZXW6YQ=');
assert(encodeB32('fooba') === 'MZXW6YTB', 'fooba -> MZXW6YTB (no padding)');
assert(encodeB32('foobar') === 'MZXW6YTBOI======', 'foobar vector');
assert(encodeB32('Hello!').length % 8 === 0, 'Hello! encoded length multiple of 8');
// Decode behaviours asserted in guide:
assert(decodeB32('MY======') === 'f', 'MY====== -> f');
assert(decodeB32('MY') === 'f', 'missing padding still decodes');
assert(decodeB32('my======') === 'f' && decodeB32('my') === 'f', 'lowercase decodes (toUpperCase)');
assert(decodeB32('MZXQ') === 'fo' && decodeB32('MZXW6YTB') === 'fooba', 'unpadded lengths decode');
assert(decodeB32('MZ XQ') === 'fo', 'inner whitespace removed');
assert(decodeB32('MZ\nXQ====') === 'fo', 'newline before trailing padding removed after pad strip');
assert(decodeB32('MY ======') === 'f', 'space before trailing padding: pad stripped first, then space');
assert(decodeB32('MY==========') === 'f', 'excess trailing = stripped');
assert(decodeB32('========') === '' && decodeB32('') === '' && decodeB32('   ') === '', 'empty/padding-only decode -> empty');
assert(decodeB32('M') === '', 'single char: 5 leftover bits, no byte emitted -> empty');
assert(decodeB32('MZ======') === 'f', 'non-zero pad bits ignored (MZ decodes same as MY)');
assert(decodeB32('74') === '\uFFFD', 'byte 0xFF decodes via non-fatal TextDecoder to U+FFFD');
// UTF-8 round trips:
for (const s of ['é', '€', 'café', '\u{1F600}', 'Hello!', 'a\nb', 'Scribbleminds', long]) {
  assert(decodeB32(encodeB32(s)) === s, `round trip ${JSON.stringify(s.slice(0, 20))}`);
}
// Refusals with verbatim dynamic messages:
const expectError = (input, msg) => {
  let got = null; try { decodeB32(input); } catch (e) { got = e.message; }
  assert(got === msg, `${JSON.stringify(input)} -> ${JSON.stringify(msg)} (got ${JSON.stringify(got)})`);
};
expectError('M1======', 'Invalid Base32 character: 1');
expectError('M0', 'Invalid Base32 character: 0');
expectError('m8', 'Invalid Base32 character: 8');
expectError('M9', 'Invalid Base32 character: 9');
expectError('MY!', 'Invalid Base32 character: !');
expectError('MY-', 'Invalid Base32 character: -');
expectError('MY====== ', 'Invalid Base32 character: =');
expectError('MY======\n', 'Invalid Base32 character: =');
expectError(' MY====== ', 'Invalid Base32 character: =');
assert(decodeB32('MZ\tXQ') === 'fo', 'tab whitespace removed in decode');
expectError('MY======MY======', 'Invalid Base32 character: =');
// Leading space alone is fine: the trailing-= strip still applies, then
// whitespace is removed. The asymmetry comes from the order of the two
// replaces in the decode branch (pad strip BEFORE whitespace removal).
assert(decodeB32(' MY======') === 'f', 'leading space before padded value decodes');
assert(decodeB32('MZXW6Y') === 'foo', 'six-char (non-canonical length) input decodes, leftover bits dropped');
assert(decodeB32('CO======') === '\u0013', 'base32hex CO====== (for f) silently decodes to U+0013 here, no error');

console.log('\nAll assertions passed (or FAILs above).');

// Fixture for the Playwright spec: exact replica outputs.
const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'base32-encoder');
mkdirSync(fixtureDir, { recursive: true });
const refusals = [
  ['digit 1', 'M1======'],
  ['digit 0', 'M0'],
  ['digit 8', 'M8'],
  ['digit 9', 'M9'],
  ['bang', 'MY!'],
  ['hyphen', 'MY-'],
  ['padded trailing space', 'MY====== '],
  ['padded trailing newline', 'MY======\n'],
  ['padded both sides spaced', ' MY====== '],
  ['two padded values', 'MY======MY======'],
];
const fixture = {
  encode: encodeCases.map(([name, input]) => ({ name, input, expected: encodeB32(input) })),
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeB32(input) })),
  refusals: refusals.map(([name, input]) => {
    let error = null; try { decodeB32(input); } catch (e) { error = e.message; }
    return { name, input, error };
  }),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/base32-encoder/cases.json');
