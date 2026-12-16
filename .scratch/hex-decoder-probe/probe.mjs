// Probe replicating the hex-decoder branch of src/tools/suite/dev-suite.ts
// (lines 332-338) verbatim, to verify every claim in the landing guide:
//   const clean = input.replace(/0x/gi, '').replace(/[^0-9a-f]/gi, '');
//   if (clean.length % 2 !== 0) throw new Error('Hex string must have an
//     even number of hex digits.');
//   const bytes = new Uint8Array(clean.length / 2);
//   for (let i = 0; i < clean.length; i += 2)
//     bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
//   return new TextDecoder().decode(bytes);
// TextDecoder with no options is UTF-8 with fatal:false (lossy: invalid
// sequences become U+FFFD), in Node and in browsers alike (WHATWG Encoding),
// so Node results here match the browser UI.
// Writes tests/fixtures/examples/hex-decoder/cases.json with the exact
// outputs this replica produces; tests/hex-decoder-landing.spec.ts replays
// those cases through the real controls.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ERROR = 'Hex string must have an even number of hex digits.';

function decodeHex(input) {
  const clean = input.replace(/0x/gi, '').replace(/[^0-9a-f]/gi, '');
  if (clean.length % 2 !== 0) throw new Error(ERROR);
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  return new TextDecoder().decode(bytes);
}

const decodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['non-hex letters only', 'ZZZZ'],
  ['punctuation only', '!!!'],
  ['bare 0x', '0x'],
  ['Hello contiguous lowercase', '48656c6c6f'],
  ['Hello space-separated', '48 65 6c 6c 6f'],
  ['Hello uppercase', '48656C6C6F'],
  ['Hello 0x-prefixed continuous', '0x48656c6c6f'],
  ['Hello 0X-prefixed continuous', '0X48656c6C6F'],
  ['Hello 0x per byte spaced', '0x48 0x65 0x6c 0x6c 0x6f'],
  ['Hello commas colons dashes newline', '48,65:6c-6c\n6f'],
  ['Hello tabs and newlines between pairs', '48\t65\n6c 6c\t6f'],
  ['Hello invalid G stripped', '48GG65GG6cGG6cGG6f'],
  ['He 0x per byte', '0x48 0x65'],
  ['AB internal 0x between bytes', '410x42'],
  ['Scribbleminds spaced', '53 63 72 69 62 62 6c 65 6d 69 6e 64 73'],
  ['cafe with e-acute UTF-8', '636166c3a9'],
  ['euro sign UTF-8', 'e282ac'],
  ['CJK UTF-8', 'e4b8ade69687'],
  ['grinning face 4-byte UTF-8', 'f09f9880'],
  ['A space B via 20 byte', '412042'],
  ['a newline b via 0a byte', '610a62'],
  ['tab then A via 09 byte', '0941'],
  ['NUL then A via 00 byte', '0041'],
  ['single ff lossy', 'ff'],
  ['ff then A lossy', 'ff41'],
  ['truncated c3 lead lossy', 'c3'],
  ['c3 28 invalid continuation lossy', 'c328'],
  ['e9 Latin-1 e-acute attempt lossy', 'e9'],
  ['deadbeef word bytes lossy', 'deadbeef'],
];

const refusalCases = [
  ['odd Hello missing digit', '48656c6c6'],
  ['single digit', '4'],
  ['spaced odd tail', '48 65 6'],
  ['0x then single digit', '0x4'],
  ['plain word hello leaves one hex digit e', 'hello'],
  ['three digits', '4A6'],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('DECODE CASES:');
for (const [name, input] of decodeCases) {
  let out;
  try { out = decodeHex(input); } catch (e) { out = `ERROR: ${e.message}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nREFUSAL CASES (expect verbatim error):');
for (const [name, input] of refusalCases) {
  let out;
  try { out = decodeHex(input); } catch (e) { out = `ERROR: ${JSON.stringify(e.message)}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nROUND TRIPS / BYTE CHECKS:');
const encoder = new TextEncoder();
for (const text of ['Hello', 'café', '€', '中文', '\u{1F600}', 'A B', 'a\nb']) {
  const hex = Array.from(encoder.encode(text), (b) => b.toString(16).padStart(2, '0')).join('');
  show(`  ${JSON.stringify(text)} textencoder hex ${hex} ->`, decodeHex(hex));
}
show('  code points of ff output:', [...decodeHex('ff')].map((c) => c.codePointAt(0).toString(16)));
show('  code points of c328 output:', [...decodeHex('c328')].map((c) => c.codePointAt(0).toString(16)));
show('  code points of deadbeef output:', [...decodeHex('deadbeef')].map((c) => c.codePointAt(0).toString(16)));
show('  0041 length and first code:', [decodeHex('0041').length, decodeHex('0041').charCodeAt(0)]);

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(decodeHex('48656c6c6f') === 'Hello', 'contiguous Hello');
assert(decodeHex('48 65 6c 6c 6f') === 'Hello', 'spaced Hello');
assert(decodeHex('48656C6C6F') === 'Hello', 'uppercase Hello');
assert(decodeHex('0x48656c6c6f') === 'Hello', '0x continuous Hello');
assert(decodeHex('0X48656c6C6F') === 'Hello', '0X continuous Hello');
assert(decodeHex('0x48 0x65 0x6c 0x6c 0x6f') === 'Hello', '0x per byte Hello');
assert(decodeHex('48,65:6c-6c\n6f') === 'Hello', 'comma colon dash newline stripped');
assert(decodeHex('48\t65\n6c 6c\t6f') === 'Hello', 'tabs/newlines stripped');
assert(decodeHex('48GG65GG6cGG6cGG6f') === 'Hello', 'G letters stripped, not an error');
assert(decodeHex('410x42') === 'AB', '0x removed even between bytes, not only as a prefix');
assert(decodeHex('53 63 72 69 62 62 6c 65 6d 69 6e 64 73') === 'Scribbleminds', 'Scribbleminds fixture input');
assert(decodeHex('636166c3a9') === 'café', 'UTF-8 e-acute two bytes c3 a9');
assert(decodeHex('e282ac') === '€', 'euro three bytes');
assert(decodeHex('e4b8ade69687') === '中文', 'CJK three bytes each');
assert(decodeHex('f09f9880') === '\u{1F600}', 'emoji four bytes');
assert(decodeHex('412042') === 'A B', '20 byte is space');
assert(decodeHex('610a62') === 'a\nb', '0a byte is line feed');
assert(decodeHex('0941') === '\tA', '09 byte is tab');
assert(decodeHex('0041').length === 2 && decodeHex('0041').charCodeAt(0) === 0, '00 byte is NUL');
assert(decodeHex('') === '', 'empty -> empty, no error');
assert(decodeHex('   ') === '', 'spaces only -> empty');
assert(decodeHex('ZZZZ') === '', 'non-hex only -> empty (stripped)');
assert(decodeHex('!!!') === '', 'punctuation only -> empty (stripped)');
assert(decodeHex('0x') === '', 'bare 0x -> empty');
assert(decodeHex('ff') === '\uFFFD', 'ff -> one U+FFFD lossy');
assert(decodeHex('ff41') === '\uFFFD' + 'A', 'ff41 -> replacement + A');
assert(decodeHex('c3') === '\uFFFD', 'truncated c3 -> U+FFFD');
assert(decodeHex('c328') === '\uFFFD' + '(', 'c3 28 -> replacement + (');
assert(decodeHex('e9') === '\uFFFD', 'e9 alone -> U+FFFD, no Latin-1 fallback');
for (const [name, input] of refusalCases) {
  let msg = null;
  try { decodeHex(input); } catch (e) { msg = e.message; }
  assert(msg === ERROR, `refusal ${name} throws verbatim error (got ${JSON.stringify(msg)})`);
}
console.log('\nAll assertions passed.');

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'hex-decoder');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeHex(input) })),
  refusals: refusalCases.map(([name, input]) => ({ name, input, error: ERROR })),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/hex-decoder/cases.json');
