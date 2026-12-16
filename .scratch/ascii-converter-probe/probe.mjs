// Probe replicating the ascii-converter branch of src/tools/suite/dev-suite.ts
// (lines 354-362) verbatim, to verify every conversion claim in the landing
// guide against the values the UI actually renders:
//   encode: Array.from(input, (ch) => ch.charCodeAt(0)).join(' ')
//   decode: input.trim().split(/[\s,]+/).filter(Boolean).map(Number);
//           refuse unless every code is an integer in 0..127, with the
//           verbatim error 'Enter decimal ASCII codes between 0 and 127.';
//           String.fromCharCode(...codes)
// Writes tests/fixtures/examples/ascii-converter/cases.json with the exact
// outputs this replica produces; tests/ascii-converter-landing.spec.ts
// replays those cases through the real controls.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ERROR = 'Enter decimal ASCII codes between 0 and 127.';

function encodeAscii(input) {
  return Array.from(input, (ch) => ch.charCodeAt(0)).join(' ');
}

function decodeAscii(input) {
  const codes = input.trim().split(/[\s,]+/).filter(Boolean).map(Number);
  if (codes.some((n) => !Number.isInteger(n) || n < 0 || n > 127)) throw new Error(ERROR);
  return String.fromCharCode(...codes);
}

const encodeCases = [
  ['empty', ''],
  ['Hi', 'Hi'],
  ['Hello', 'Hello'],
  ['Hi!', 'Hi!'],
  ['single space', ' '],
  ['A space B', 'A B'],
  ['a space b', 'a b'],
  ['digit 0', '0'],
  ['tab', '\t'],
  ['line break inside', 'a\nb'],
  ['DEL char', '\x7f'],
  ['e-acute U+00E9', 'é'],
  ['euro sign', '€'],
  ['cafe with e-acute', 'café'],
  ['grinning face U+1F600', '\u{1F600}'],
  ['A + e-acute + emoji', 'Aé\u{1F600}'],
  ['e + combining acute U+0301', 'e\u0301'],
];

const decodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['Hi space-separated', '72 105'],
  ['Hi! space-separated', '72 105 33'],
  ['Hi! comma-separated', '72,105,33'],
  ['Hi! comma+space', '72, 105, 33'],
  ['Hi double space', '72  105'],
  ['Hi newline separated', '72\n105'],
  ['Hi tab separated', '72\t105'],
  ['padded Hi', ' 72 105 '],
  ['A space B', '65 32 66'],
  ['single space code', '32'],
  ['digit 0 code', '48'],
  ['tab code then A', '9 65'],
  ['line feed code inside', '97 10 98'],
  ['leading-zero code 065', '065'],
  ['plus-signed code +65', '+65'],
  ['whole-valued 65.0', '65.0'],
  ['hex-looking 0x41 via Number()', '0x41'],
  ['exponent-looking 1e2 via Number()', '1e2'],
];

const refusalCases = [
  ['code 128', '128'],
  ['encoded e-acute 233', '233'],
  ['encoded emoji 55357', '55357'],
  ['negative code', '-1'],
  ['fractional code', '65.5'],
  ['letters', 'abc'],
  ['valid then letters', '72 abc'],
  ['unseparated run 72105', '72105'],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('ENCODE CASES:');
for (const [name, input] of encodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, encodeAscii(input));

console.log('\nDECODE CASES:');
for (const [name, input] of decodeCases) {
  let out;
  try { out = decodeAscii(input); } catch (e) { out = `ERROR: ${e.message}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nREFUSAL CASES (expect verbatim error):');
for (const [name, input] of refusalCases) {
  let out;
  try { out = decodeAscii(input); } catch (e) { out = `ERROR: ${JSON.stringify(e.message)}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nROUND TRIPS:');
show('  ASCII "Hello, World!" encode->decode', decodeAscii(encodeAscii('Hello, World!')));
show('  "cafe" (e-acute) encode output fed back to decode:', (() => { try { return decodeAscii(encodeAscii('café')); } catch (e) { return `ERROR: ${e.message}`; } })());
show('  emoji encode output fed back to decode:', (() => { try { return decodeAscii(encodeAscii('\u{1F600}')); } catch (e) { return `ERROR: ${e.message}`; } })());
show('  charCodeAt units of U+1F600:', ['\u{1F600}'.charCodeAt(0), '\u{1F600}'.charCodeAt(1), '\u{1F600}'.codePointAt(0)]);
show('  code point of U+00E9 / U+20AC:', ['é'.codePointAt(0), '€'.codePointAt(0)]);

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(encodeAscii('Hi') === '72 105', 'Hi -> 72 105');
assert(encodeAscii('Hi!') === '72 105 33', 'Hi! -> 72 105 33');
assert(encodeAscii(' ') === '32', 'space -> 32');
assert(encodeAscii('A B') === '65 32 66', 'A B -> 65 32 66');
assert(encodeAscii('0') === '48', 'digit 0 -> 48');
assert(encodeAscii('\t') === '9' && encodeAscii('a\nb') === '97 10 98', 'tab=9, line break=10');
assert(encodeAscii('') === '', 'empty encode -> empty, no error');
assert(encodeAscii('é') === '233', 'e-acute U+00E9 -> 233 (one number)');
assert(encodeAscii('€') === '8364', 'euro U+20AC -> 8364');
assert(encodeAscii('café') === '99 97 102 233', 'cafe -> 99 97 102 233');
assert(encodeAscii('\u{1F600}') === '55357', 'emoji -> single high-surrogate unit 55357, not a pair');
assert(encodeAscii('e\u0301') === '101 769', 'decomposed accent -> two code points 101 769');
assert(decodeAscii('72 105') === 'Hi', 'decode spaces');
assert(decodeAscii('72,105,33') === 'Hi!', 'decode commas without spaces');
assert(decodeAscii('72, 105, 33') === 'Hi!', 'decode comma+space');
assert(decodeAscii('72  105') === 'Hi', 'decode repeated spaces');
assert(decodeAscii('72\n105') === 'Hi' && decodeAscii('72\t105') === 'Hi', 'decode newline/tab separators');
assert(decodeAscii(' 72 105 ') === 'Hi', 'decode ignores outer separators');
assert(decodeAscii('65 32 66') === 'A B' && decodeAscii('32') === ' ', 'code 32 is the space character');
assert(decodeAscii('') === '' && decodeAscii('   ') === '', 'empty/blank decode -> empty, no error');
assert(decodeAscii('0').charCodeAt(0) === 0 && decodeAscii('0').length === 1, 'code 0 -> one NUL character');
assert(decodeAscii('127').charCodeAt(0) === 127, 'code 127 -> DEL character');
assert(decodeAscii('9 65') === '\tA', 'code 9 -> tab character');
assert(decodeAscii('065') === 'A' && decodeAscii('+65') === 'A' && decodeAscii('65.0') === 'A', 'Number() whole-value spellings parse');
assert(decodeAscii('0x41') === 'A', 'Number() parses 0x41 as 65');
assert(decodeAscii('1e2') === 'd', 'Number() parses 1e2 as 100');
for (const [name, input] of refusalCases) {
  let msg = null;
  try { decodeAscii(input); } catch (e) { msg = e.message; }
  assert(msg === ERROR, `refusal ${name} throws the verbatim error (got ${JSON.stringify(msg)})`);
}
assert(decodeAscii(encodeAscii('Hello, World!')) === 'Hello, World!', 'ASCII round trip is exact');
assert(encodeAscii('Hello, World!') === '72 101 108 108 111 44 32 87 111 114 108 100 33', 'Hello, World! codes');
console.log('\nAll assertions passed.');

// Fixture: the exact replica outputs the Playwright spec replays live.
const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'ascii-converter');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  encode: encodeCases.map(([name, input]) => ({ name, input, expected: encodeAscii(input) })),
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeAscii(input) })),
  refusals: refusalCases.map(([name, input]) => ({ name, input, error: ERROR })),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/ascii-converter/cases.json');
