// Probe replicating the binary-converter branch of src/tools/suite/dev-suite.ts
// (lines 340-352) verbatim, to verify every conversion claim in the landing
// guide against the values the processor produces:
//   encode: TextEncoder().encode(input), each byte b.toString(2).padStart(8,'0'),
//           joined with single spaces
//   decode: input.trim().split(/\s+/).filter(Boolean); each chunk must match
//           /^[01]{1,8}$/ or throw `Invalid binary byte: "${chunk}"`;
//           parseInt(chunk, 2) into a Uint8Array, then TextDecoder().decode()
// Node's global TextEncoder/TextDecoder implement the same WHATWG algorithms
// as the browser, so this replica is equivalent to the shipped branch for
// these inputs (stated as equivalence of the replicated logic, not tested
// here against a running server).
// Writes tests/fixtures/examples/binary-converter/cases.json with the exact
// outputs this replica produces; tests/binary-converter-landing.spec.ts
// replays those cases through the real controls.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function encodeBinary(input) {
  const bytes = new TextEncoder().encode(input);
  return Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' ');
}

function decodeBinary(input) {
  const chunks = input.trim().split(/\s+/).filter(Boolean);
  const bytes = new Uint8Array(chunks.map((c) => {
    if (!/^[01]{1,8}$/.test(c)) throw new Error(`Invalid binary byte: "${c}"`);
    return parseInt(c, 2);
  }));
  return new TextDecoder().decode(bytes);
}

const encodeCases = [
  ['empty', ''],
  ['A', 'A'],
  ['Hi', 'Hi'],
  ['Hi!', 'Hi!'],
  ['Hello', 'Hello'],
  ['single space', ' '],
  ['A space B', 'A B'],
  ['digit 0', '0'],
  ['lowercase a', 'a'],
  ['tab', '\t'],
  ['line break inside', 'a\nb'],
  ['e-acute U+00E9', 'é'],
  ['cafe with e-acute', 'café'],
  ['euro sign', '€'],
  ['grinning face U+1F600', '\u{1F600}'],
  ['e + combining acute U+0301', 'e\u0301'],
];

const decodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['A 8-bit', '01000001'],
  ['A 7-bit 1000001', '1000001'],
  ['Hi space-separated', '01001000 01101001'],
  ['Hi! space-separated', '01001000 01101001 00100001'],
  ['Hi double space', '01001000  01101001'],
  ['Hi newline separated', '01001000\n01101001'],
  ['Hi tab separated', '01001000\t01101001'],
  ['padded Hi', ' 01001000 01101001 '],
  ['A space B', '01000001 00100000 01000010'],
  ['single space code', '00100000'],
  ['digit 0 code', '00110000'],
  ['lowercase a code', '01100001'],
  ['tab code then A', '00001001 01000001'],
  ['line feed code inside', '01100001 00001010 01100010'],
  ['single bit 1', '1'],
  ['single bit 0', '0'],
  ['short group 101', '101'],
  ['e-acute UTF-8 pair', '11000011 10101001'],
  ['cafe UTF-8', '01100011 01100001 01100110 11000011 10101001'],
  ['euro UTF-8 triple', '11100010 10000010 10101100'],
  ['emoji UTF-8 quadruple', '11110000 10011111 10011000 10000000'],
  ['lone byte 11111111', '11111111'],
  ['lone lead byte 11000011', '11000011'],
  ['lone continuation 10000001', '10000001'],
  ['single byte 11101001 (233 alone)', '11101001'],
];

const refusalCases = [
  ['digit 2 in group', '01000012'],
  ['single digit 2', '2'],
  ['nine-bit group', '010000010'],
  ['unseparated 16-bit run', '0100100001101001'],
  ['comma-joined groups', '01001000,01101001'],
  ['letters', 'abc'],
  ['plain Hi pasted to decode', 'Hi'],
  ['valid then bad digit', '01001000 01101002'],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('ENCODE CASES:');
for (const [name, input] of encodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, encodeBinary(input));

console.log('\nDECODE CASES:');
for (const [name, input] of decodeCases) {
  let out;
  try { out = decodeBinary(input); } catch (e) { out = `ERROR: ${e.message}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nREFUSAL CASES (expect verbatim Invalid binary byte: "<chunk>"):');
for (const [name, input] of refusalCases) {
  let out;
  try { out = decodeBinary(input); } catch (e) { out = `ERROR: ${JSON.stringify(e.message)}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nROUND TRIPS / BYTES:');
show('  "Hi!" encode->decode', decodeBinary(encodeBinary('Hi!')));
show('  "café" encode->decode', decodeBinary(encodeBinary('café')));
show('  emoji encode->decode', decodeBinary(encodeBinary('\u{1F600}')));
show('  UTF-8 bytes of é:', [...new TextEncoder().encode('é')]);
show('  UTF-8 bytes of €:', [...new TextEncoder().encode('€')]);
show('  UTF-8 bytes of U+1F600:', [...new TextEncoder().encode('\u{1F600}')]);
show('  UTF-8 bytes of e + U+0301:', [...new TextEncoder().encode('e\u0301')]);
show('  code point of é (233 binary single group would be):', (233).toString(2).padStart(8, '0'));

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(encodeBinary('A') === '01000001', 'A -> 01000001 (65)');
assert(encodeBinary('Hi') === '01001000 01101001', 'Hi -> 01001000 01101001');
assert(encodeBinary('Hi!') === '01001000 01101001 00100001', 'Hi! groups');
assert(encodeBinary(' ') === '00100000', 'space -> 00100000 (32)');
assert(encodeBinary('A B') === '01000001 00100000 01000010', 'A B: space is its own group');
assert(encodeBinary('0') === '00110000', 'digit 0 -> 00110000 (48), leading zeros padded');
assert(encodeBinary('a') === '01100001', 'a -> 01100001 (97)');
assert(encodeBinary('\t') === '00001001' && encodeBinary('a\nb') === '01100001 00001010 01100010', 'tab=00001001, line break=00001010');
assert(encodeBinary('') === '', 'empty encode -> empty, no error');
assert(encodeBinary('é') === '11000011 10101001', 'é -> two UTF-8 groups (195, 169)');
assert(encodeBinary('é') !== '11101001', 'é is NOT the single 8-bit group for code point 233');
assert(encodeBinary('€') === '11100010 10000010 10101100', '€ -> three UTF-8 groups');
assert(encodeBinary('\u{1F600}') === '11110000 10011111 10011000 10000000', 'emoji -> four UTF-8 groups');
assert(encodeBinary('café') === '01100011 01100001 01100110 11000011 10101001', 'café -> five groups');
assert(encodeBinary('e\u0301') === '01100101 11001100 10000001', 'e + combining acute -> three groups (e byte + 2 for U+0301)');
assert(decodeBinary('01001000 01101001') === 'Hi', 'decode spaced Hi');
assert(decodeBinary('01001000  01101001') === 'Hi', 'decode double space');
assert(decodeBinary('01001000\n01101001') === 'Hi' && decodeBinary('01001000\t01101001') === 'Hi', 'decode newline/tab separators');
assert(decodeBinary(' 01001000 01101001 ') === 'Hi', 'decode ignores outer whitespace');
assert(decodeBinary('1000001') === 'A', 'decode accepts 7-bit group 1000001 as 65');
assert(decodeBinary('1').charCodeAt(0) === 1 && decodeBinary('1').length === 1, 'decode accepts 1-bit group "1" as byte 1');
assert(decodeBinary('101').charCodeAt(0) === 5, 'decode accepts 3-bit group 101 as byte 5');
assert(decodeBinary('0').charCodeAt(0) === 0 && decodeBinary('0').length === 1, '"0" -> one NUL byte');
assert(decodeBinary('01000001 00100000 01000010') === 'A B' && decodeBinary('00100000') === ' ', '00100000 is the space character');
assert(decodeBinary('00001001 01000001') === '\tA', '00001001 -> tab');
assert(decodeBinary('') === '' && decodeBinary('   ') === '', 'empty/blank decode -> empty, no error');
assert(decodeBinary('11000011 10101001') === 'é', 'decode UTF-8 pair -> é');
assert(decodeBinary('11111111') === '�', 'lone 11111111 -> one U+FFFD');
assert(decodeBinary('11000011') === '�', 'lone lead byte 11000011 -> one U+FFFD');
assert(decodeBinary('11101001') === '�', 'single byte 11101001 alone is incomplete UTF-8 -> U+FFFD, not é');
for (const [name, input] of refusalCases) {
  const badChunk = input.trim().split(/\s+/).filter(Boolean).find((c) => !/^[01]{1,8}$/.test(c));
  let msg = null;
  try { decodeBinary(input); } catch (e) { msg = e.message; }
  assert(msg === `Invalid binary byte: "${badChunk}"`, `refusal ${name} throws verbatim for chunk ${JSON.stringify(badChunk)} (got ${JSON.stringify(msg)})`);
}
assert(decodeBinary(encodeBinary('Hello, World!')) === 'Hello, World!', 'ASCII round trip exact');
assert(decodeBinary(encodeBinary('café')) === 'café' && decodeBinary(encodeBinary('\u{1F600}')) === '\u{1F600}', 'UTF-8 round trips exact');
console.log('\nAll assertions passed.');

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'binary-converter');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  encode: encodeCases.map(([name, input]) => ({ name, input, expected: encodeBinary(input) })),
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeBinary(input) })),
  refusals: refusalCases.map(([name, input]) => {
    const badChunk = input.trim().split(/\s+/).filter(Boolean).find((c) => !/^[01]{1,8}$/.test(c));
    return { name, input, error: `Invalid binary byte: "${badChunk}"` };
  }),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/binary-converter/cases.json');
