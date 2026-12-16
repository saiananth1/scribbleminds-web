// Probe replicating the code-point-converter branch of
// src/tools/suite/dev-extras.ts (lines 302-309) verbatim:
//   decode: const cps = input.match(/U\+[0-9A-Fa-f]{4,6}/g) ?? [];
//           return { text: cps.map((tok) =>
//             String.fromCodePoint(parseInt(tok.slice(2), 16))).join('') };
//   encode: return { text: [...input].map((c) =>
//             `U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase()
//                   .padStart(4, '0')}`).join(' ') };
// Writes tests/fixtures/examples/code-point-converter/cases.json with the
// exact outputs this replica produces; tests/code-point-converter-landing.spec.ts
// replays those cases through the real controls. Tab/NUL/max/7-digit and
// lone-surrogate decode cases are asserted here only (see the spec header).
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function encodeCp(input) {
  return [...input].map((c) => `U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function decodeCp(input) {
  const cps = input.match(/U\+[0-9A-Fa-f]{4,6}/g) ?? [];
  return cps.map((tok) => String.fromCodePoint(parseInt(tok.slice(2), 16))).join('');
}

const encodeCases = [
  ['empty', ''],
  ['A', 'A'],
  ['Hi', 'Hi'],
  ['Hello', 'Hello'],
  ['single space', ' '],
  ['A space B', 'A B'],
  ['digit 0', '0'],
  ['lowercase a', 'a'],
  ['tab', '\t'],
  ['line break inside', 'a\nb'],
  ['e-acute composed U+00E9', '\u00E9'],
  ['cafe with e-acute', 'caf\u00E9'],
  ['euro sign', '\u20AC'],
  ['CJK BMP U+4E2D', '\u4E2D'],
  ['CJK astral U+20BB7', '\u{20BB7}'],
  ['grinning face U+1F600', '\u{1F600}'],
  ['A + e-acute + emoji', 'A\u00E9\u{1F600}'],
  ['wave + skin tone', '\u{1F44B}\u{1F3FD}'],
  ['flag JP regional indicators', '\u{1F1EF}\u{1F1F5}'],
  ['e + combining acute U+0301', 'e\u0301'],
];

const decodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['single A', 'U+0041'],
  ['Hi space-separated', 'U+0048 U+0069'],
  ['Hi adjacent', 'U+0048U+0069'],
  ['Hi comma-separated', 'U+0048,U+0069'],
  ['Hi newline separated', 'U+0048\nU+0069'],
  ['Hi tab separated', 'U+0048\tU+0069'],
  ['text around a token', 'x U+0041 y'],
  ['A space B', 'U+0041 U+0020 U+0042'],
  ['single space code', 'U+0020'],
  ['digit 0 code', 'U+0030'],
  ['tab code then A', 'U+0009 U+0041'],
  ['line feed code inside', 'U+0061 U+000A U+0062'],
  ['lowercase hex digits', 'U+00e9'],
  ['six-digit leading zeros', 'U+000041'],
  ['cafe code points', 'U+0063 U+0061 U+0066 U+00E9'],
  ['euro sign', 'U+20AC'],
  ['lowercase hex euro', 'U+20ac'],
  ['CJK BMP', 'U+4E2D'],
  ['CJK astral', 'U+20BB7'],
  ['grinning face astral', 'U+1F600'],
  ['emoji as surrogate pair tokens', 'U+D83D U+DE00'],
  ['e + combining acute', 'U+0065 U+0301'],
  ['lowercase u ignored', 'u+0041'],
  ['two-digit short form ignored', 'U+41'],
  ['three-digit short form ignored', 'U+041'],
  ['plain decimal ignored', '65 66'],
  ['0x form ignored', '0x41 0x42'],
  ['backslash-u escape ignored', '\\u0041'],
  ['plain text ignored', 'Hi'],
];

const refusalCases = [
  ['U+110000 just above max', 'U+110000'],
  ['U+FFFFFF six Fs', 'U+FFFFFF'],
  ['seven digits take first six', 'U+1234567'],
  ['valid then invalid', 'U+0041 U+110000'],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('ENCODE CASES:');
for (const [name, input] of encodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, encodeCp(input));

console.log('\nDECODE CASES:');
for (const [name, input] of decodeCases) {
  let out;
  try { out = decodeCp(input); } catch (e) { out = `ERROR: ${e.message}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nREFUSAL CASES (expect RangeError verbatim):');
for (const [name, input] of refusalCases) {
  let out;
  try { out = decodeCp(input); } catch (e) { out = `ERROR ${e.constructor.name}: ${JSON.stringify(e.message)}`; }
  show(`  ${name} ${JSON.stringify(input)} ->`, out);
}

console.log('\nPROBE-ONLY CASES:');
show('  encode tab ->', encodeCp('\t'));
show('  decode U+0000 -> code units', [...decodeCp('U+0000')].map((c) => c.codePointAt(0)));
show('  decode U+10FFFF -> code point', decodeCp('U+10FFFF').codePointAt(0));
show('  decode U+0000041 (7 digits) -> code points', [...decodeCp('U+0000041')].map((c) => c.codePointAt(0)));
show('  decode single U+D83D -> length/charCode', [decodeCp('U+D83D').length, decodeCp('U+D83D').charCodeAt(0)]);
show('  decode U+D83D U+DE00 === grinning face', decodeCp('U+D83D U+DE00') === '\u{1F600}');
show('  decode U+01F600 (six-digit astral) === grinning face', decodeCp('U+01F600') === '\u{1F600}');
show('  encode flag JP ->', encodeCp('\u{1F1EF}\u{1F1F5}'));
show('  [...emoji].length / emoji.length (UTF-16 units)', [[...'\u{1F600}'].length, '\u{1F600}'.length]);
show('  [...astral CJK].length / .length', [[...'\u{20BB7}'].length, '\u{20BB7}'.length]);

console.log('\nROUND TRIPS:');
for (const s of ['Hello', 'caf\u00E9', 'A B', '\u4E2D\u{20BB7}', '\u{1F600}', 'e\u0301']) {
  show(`  ${JSON.stringify(s)} encode->decode === input`, decodeCp(encodeCp(s)) === s);
}

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(encodeCp('A') === 'U+0041', 'A -> U+0041');
assert(encodeCp('Hi') === 'U+0048 U+0069', 'Hi');
assert(encodeCp('Hello') === 'U+0048 U+0065 U+006C U+006C U+006F', 'Hello');
assert(encodeCp(' ') === 'U+0020' && encodeCp('A B') === 'U+0041 U+0020 U+0042', 'space is U+0020');
assert(encodeCp('0') === 'U+0030' && encodeCp('a') === 'U+0061', 'digit/lowercase anchors');
assert(encodeCp('\t') === 'U+0009', 'tab padded to 4 hex digits U+0009');
assert(encodeCp('a\nb') === 'U+0061 U+000A U+0062', 'line break U+000A');
assert(encodeCp('') === '', 'empty encode -> empty, no error');
assert(encodeCp('\u00E9') === 'U+00E9', 'composed e-acute one code point');
assert(encodeCp('caf\u00E9') === 'U+0063 U+0061 U+0066 U+00E9', 'cafe composed');
assert(encodeCp('\u20AC') === 'U+20AC', 'euro U+20AC uppercase hex');
assert(encodeCp('\u4E2D') === 'U+4E2D', 'CJK BMP');
assert(encodeCp('\u{20BB7}') === 'U+20BB7', 'astral CJK one token 5 hex digits');
assert(encodeCp('\u{1F600}') === 'U+1F600', 'emoji astral one token, not surrogate pair tokens');
assert(encodeCp('\u{1F600}').split(' ').length === 1, 'emoji is a single token');
assert(encodeCp('A\u00E9\u{1F600}') === 'U+0041 U+00E9 U+1F600', 'mixed');
assert(encodeCp('e\u0301') === 'U+0065 U+0301', 'decomposed accent -> two code points');
assert(encodeCp('\u{1F44B}\u{1F3FD}') === 'U+1F44B U+1F3FD', 'wave+skin tone two code points, not one grapheme');
assert(encodeCp('\u{1F1EF}\u{1F1F5}') === 'U+1F1EF U+1F1F5', 'flag two regional indicators');
assert([...'\u{1F600}'].length === 1 && '\u{1F600}'.length === 2, 'spread iterates code points, length counts UTF-16 units');
assert(!encodeCp('Hi').includes('0x'), 'encode writes U+ prefix, never 0x');
assert(decodeCp('U+0041') === 'A', 'decode single');
assert(decodeCp('U+0048 U+0069') === 'Hi', 'decode spaced');
assert(decodeCp('U+0048U+0069') === 'Hi', 'decode adjacent, no separator needed');
assert(decodeCp('U+0048,U+0069') === 'Hi' && decodeCp('U+0048\nU+0069') === 'Hi' && decodeCp('U+0048\tU+0069') === 'Hi', 'decode ignores separator characters');
assert(decodeCp('x U+0041 y') === 'A', 'surrounding text ignored');
assert(decodeCp('U+0041 U+0020 U+0042') === 'A B' && decodeCp('U+0020') === ' ', 'U+0020 is the space');
assert(decodeCp('U+0009 U+0041') === '\tA', 'U+0009 tab');
assert(decodeCp('U+00e9') === '\u00E9', 'lowercase hex digits accepted');
assert(decodeCp('U+20ac') === '\u20AC', 'lowercase hex euro');
assert(decodeCp('U+000041') === 'A', 'six-digit leading zeros');
assert(decodeCp('U+01F600') === '\u{1F600}', 'six-digit padded astral token');
assert(decodeCp('') === '' && decodeCp('   ') === '', 'empty/blank decode -> empty, no error');
assert(decodeCp('u+0041') === '', 'lowercase u never matches (pattern has no i flag)');
assert(decodeCp('U+41') === '' && decodeCp('U+041') === '', 'fewer than 4 hex digits never matches');
assert(decodeCp('65 66') === '' && decodeCp('0x41 0x42') === '' && decodeCp('\\u0041') === '' && decodeCp('Hi') === '', 'decimal, 0x, backslash-u and plain text silently ignored');
assert(decodeCp('U+1F600') === '\u{1F600}', 'astral decode');
assert(decodeCp('U+20BB7') === '\u{20BB7}', 'astral CJK decode');
assert(decodeCp('U+D83D U+DE00') === '\u{1F600}', 'surrogate tokens join into the emoji');
assert(decodeCp('U+D83D').length === 1 && decodeCp('U+D83D').charCodeAt(0) === 0xD83D, 'single surrogate token decodes to a lone surrogate, no throw');
assert(decodeCp('U+0000').length === 1 && decodeCp('U+0000').charCodeAt(0) === 0, 'U+0000 -> one NUL character');
assert(decodeCp('U+10FFFF').codePointAt(0) === 0x10FFFF, 'U+10FFFF is the largest accepted value');
assert([...decodeCp('U+0000041')].map((c) => c.codePointAt(0)).join(',') === '4', '7-digit form matches first 6 digits only (U+0004), rest ignored');
assert(decodeCp('U+0065 U+0301') === 'e\u0301', 'decomposed decode round-trips as two code points');
for (const [name, input] of refusalCases) {
  let msg = null; let ctor = null;
  try { decodeCp(input); } catch (e) { msg = e.message; ctor = e.constructor.name; }
  console.log(`  refusal ${name}: ${ctor}: ${JSON.stringify(msg)}`);
  assert(ctor === 'RangeError' && /^Invalid code point \d+$/.test(msg ?? ''), `refusal ${name} throws RangeError verbatim (got ${ctor}: ${JSON.stringify(msg)})`);
}
assert(decodeCp(encodeCp('Hello, World!')) === 'Hello, World!', 'round trip exact');
console.log('\nAll assertions passed.');

// Fixture: the exact replica outputs the Playwright spec replays live.
// Refusal error strings are captured from the replica, not hand-typed.
const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'code-point-converter');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  encode: encodeCases.map(([name, input]) => ({ name, input, expected: encodeCp(input) })),
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeCp(input) })),
  refusals: refusalCases.map(([name, input]) => {
    let error = '';
    try { decodeCp(input); } catch (e) { error = e.message; }
    return { name, input, error };
  }),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/code-point-converter/cases.json');
