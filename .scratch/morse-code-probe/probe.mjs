// Probe replicating the morse-code branch of src/tools/suite/dev-suite.ts
// (lines 387-407) verbatim, to verify every claim in the landing guide
// against the values the UI actually renders:
//   MORSE map: A-Z and 0-9 only (lines 388-393); no punctuation entries.
//   REV: reverse map built from MORSE (line 394).
//   decode (lines 395-400): input.trim().split(/\s*\/\s*|\s{3,}/), each word
//     trimmed, split on /\s+/, each token mapped via REV[tok] ?? '?',
//     letters joined with '', words joined with ' '.
//   encode (lines 402-406): input.toUpperCase().trim().split(/\s+/), each
//     character mapped via MORSE[c] ?? '' (unsupported dropped), filtered,
//     joined with ' ' inside a word, words joined with ' / '.
// Writes tests/fixtures/examples/morse-code/cases.json with the exact
// outputs this replica produces; tests/morse-code-landing.spec.ts replays
// those cases through the real controls. The branch returns text only:
// there is no meta string and no thrown error in either mode.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Verbatim port of lines 388-394.
const MORSE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
};
const REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

function decodeMorse(input) {
  return input.trim().split(/\s*\/\s*|\s{3,}/).map((word) =>
    word.trim().split(/\s+/).map((tok) => REV[tok] ?? '?').join(''),
  ).join(' ');
}

function encodeMorse(input) {
  return input.toUpperCase().trim().split(/\s+/).map((w) =>
    [...w].map((c) => MORSE[c] ?? '').filter(Boolean).join(' '),
  ).join(' / ');
}

const encodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['SOS', 'SOS'],
  ['full alphabet A-Z', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  ['all digits 0-9', '0123456789'],
  ['lowercase sos', 'sos'],
  ['lowercase Hello', 'Hello'],
  ['HELLO WORLD two words', 'HELLO WORLD'],
  ['HI YOU two words', 'HI YOU'],
  ['newline between words', 'HI\nYOU'],
  ['tab between words', 'HI\tYOU'],
  ['multiple spaces between words', 'HI   YOU'],
  ['padded SOS', '  SOS  '],
  ['punctuation exclamation dropped', 'HELLO!'],
  ['punctuation question dropped', 'HI?'],
  ['punctuation full stop dropped', 'SOS.'],
  ['full stop inside a word', 'A.B'],
  ['slash inside a word dropped', 'A/B'],
  ['at sign dropped', '@SOS@'],
  ['caf\u00e9 - e-acute dropped', 'caf\u00e9'],
  ['unsupported-only word between words', 'HI @ YOU'],
  ['punctuation only', '!?@'],
];

const decodeCases = [
  ['empty', ''],
  ['spaces only', '   '],
  ['SOS letters', '... --- ...'],
  ['SOS run together is one invalid token', '...---...'],
  ['HI', '.... ..'],
  ['HELLO WORLD encoder output', '.... . .-.. .-.. --- / .-- --- .-. .-.. -..'],
  ['slash word separator', '.... .. / -.-- --- ..-'],
  ['slash without surrounding spaces merges groups', '....../.--'],
  ['triple-space word separator', '.... ..   -.-- --- ..-'],
  ['double space is a letter separator only', '....  ..'],
  ['single space letter separator', '.... ..'],
  ['tab letter separator', '....\t..'],
  ['newline letter separator', '....\n..'],
  ['padded HI', '  .... ..  '],
  ['digits 2026', '..--- ----- ..--- -....'],
  ['invalid token six dots', '......'],
  ['valid then invalid token', '.... .. ......'],
  ['invalid token between valid tokens', '.... ...... ..'],
  ['period pattern not in map', '.-.-.-'],
  ['slash punctuation pattern not in map', '-..-.'],
  ['bullet dots U+2022 not normalised', '\u2022\u2022\u2022 --- \u2022\u2022\u2022'],
  ['middle dots U+00B7 not normalised', '\u00b7\u00b7\u00b7'],
  ['em dash U+2014 not a dash', '\u2014'],
  ['letters as tokens are invalid', 'SOS'],
];

function show(label, value) {
  console.log(label, JSON.stringify(value));
}

console.log('ENCODE CASES:');
for (const [name, input] of encodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, encodeMorse(input));

console.log('\nDECODE CASES:');
for (const [name, input] of decodeCases) show(`  ${name} ${JSON.stringify(input)} ->`, decodeMorse(input));

console.log('\nMAP COMPLETENESS:');
show('  map keys', Object.keys(MORSE).join(''));
show('  map size', Object.keys(MORSE).length);
show('  reverse size', Object.keys(REV).length);
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
  if (!(ch in MORSE)) console.log('  MISSING', ch);
}
for (const ch of ['.', ',', '?', '!', "'", '/', '(', ')', ':', '=', '+', '-', '"', '@', ';', '&', '_', '$', ' ']) {
  show(`  punctuation ${JSON.stringify(ch)} in map?`, ch in MORSE);
}

console.log('\nROUND TRIPS:');
show('  SOS encode->decode', decodeMorse(encodeMorse('SOS')));
show('  HELLO WORLD encode->decode', decodeMorse(encodeMorse('HELLO WORLD')));
show('  alphabet encode->decode', decodeMorse(encodeMorse('ABCDEFGHIJKLMNOPQRSTUVWXYZ')));
show('  digits encode->decode', decodeMorse(encodeMorse('0123456789')));
show('  lowercase encode->decode (uppercased)', decodeMorse(encodeMorse('Hello World')));
show('  HELLO! encode->decode (punctuation lost)', decodeMorse(encodeMorse('HELLO!')));

// Assertions for the facts the landing guide will state.
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } };
assert(Object.keys(MORSE).length === 36, 'map has exactly 36 entries (26 letters + 10 digits)');
assert(Object.keys(REV).length === 36, 'reverse map has 36 entries - no two characters share a code');
assert(encodeMorse('SOS') === '... --- ...', 'SOS -> ... --- ...');
assert(
  encodeMorse('ABCDEFGHIJKLMNOPQRSTUVWXYZ') ===
    '.- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --..',
  'full alphabet encode',
);
assert(
  encodeMorse('0123456789') === '----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----.',
  'all digits encode',
);
assert(encodeMorse('sos') === '... --- ...', 'lowercase is uppercased before lookup');
assert(encodeMorse('Hello') === '.... . .-.. .-.. ---', 'mixed case encodes as capitals');
assert(encodeMorse('HELLO WORLD') === '.... . .-.. .-.. --- / .-- --- .-. .-.. -..', 'word separator is " / "');
assert(encodeMorse('HI\nYOU') === '.... .. / -.-- --- ..-', 'newline acts as a word separator on encode');
assert(encodeMorse('HI   YOU') === '.... .. / -.-- --- ..-', 'repeated spaces collapse to one word separator on encode');
assert(encodeMorse('  SOS  ') === '... --- ...', 'outer whitespace trimmed on encode');
assert(encodeMorse('HELLO!') === '.... . .-.. .-.. ---', 'exclamation mark silently dropped on encode');
assert(encodeMorse('HI?') === '.... ..', 'question mark silently dropped on encode');
assert(encodeMorse('SOS.') === '... --- ...', 'full stop silently dropped on encode');
assert(encodeMorse('A.B') === '.- -...', 'inner full stop dropped, A and B remain separate letters');
assert(encodeMorse('A/B') === '.- -...', 'slash dropped on encode, not a word separator there');
assert(decodeMorse('-..-.') === '?', 'slash punctuation pattern is not in the map and decodes to ?');
assert(encodeMorse('@SOS@') === '... --- ...', 'at signs silently dropped on encode');
assert(encodeMorse('caf\u00e9') === '-.-. .- ..-.', 'e-acute dropped on encode, caf remains');
assert(encodeMorse('HI @ YOU') === '.... .. /  / -.-- --- ..-', 'unsupported-only word leaves an empty segment between the / separators');
assert(encodeMorse('!?@') === '', 'punctuation-only input encodes to empty text');
assert(encodeMorse('') === '' && encodeMorse('   ') === '', 'empty/blank encode -> empty, no error');
assert(decodeMorse('... --- ...') === 'SOS', 'SOS letters decode');
assert(decodeMorse('...---...') === '?', 'run-together SOS prosign form is one unknown token -> ?');
assert(decodeMorse('.... .. / -.-- --- ..-') === 'HI YOU', 'slash separates words on decode');
assert(decodeMorse('.... ..   -.-- --- ..-') === 'HI YOU', 'three or more spaces separate words on decode');
assert(decodeMorse('....  ..') === 'HI', 'double space stays a letter separator on decode');
assert(decodeMorse('....\t..') === 'HI' && decodeMorse('....\n..') === 'HI', 'tab/newline single whitespace separates letters on decode');
assert(decodeMorse('  .... ..  ') === 'HI', 'outer whitespace trimmed on decode');
assert(decodeMorse('......') === '?', 'unknown token decodes to ?');
assert(decodeMorse('.... .. ......') === 'HI?', 'unknown token becomes ? in place, valid letters kept');
assert(decodeMorse('.-.-.-') === '?', 'period pattern is not in the map and decodes to ?');
assert(decodeMorse('\u2022\u2022\u2022 --- \u2022\u2022\u2022') === '?O?', 'bullet U+2022 is not normalised to a dot');
assert(decodeMorse('\u00b7\u00b7\u00b7') === '?', 'middle dot U+00B7 is not normalised to a dot');
assert(decodeMorse('\u2014') === '?', 'em dash U+2014 is not a dash');
assert(decodeMorse('SOS') === '?', 'plain letters fed to decode are invalid tokens -> ?');
assert(decodeMorse('') === '?' && decodeMorse('   ') === '?', 'empty/blank decode -> ? (empty token lookup)');
assert(decodeMorse(encodeMorse('HELLO WORLD')) === 'HELLO WORLD', 'alphanumeric round trip is exact');
assert(decodeMorse(encodeMorse('Hello World')) === 'HELLO WORLD', 'round trip returns uppercase');
assert(decodeMorse(encodeMorse('HELLO!')) === 'HELLO', 'round trip loses dropped punctuation');
console.log('\nAll assertions passed.');

// Fixture: the exact replica outputs the Playwright spec replays live.
const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'morse-code');
mkdirSync(fixtureDir, { recursive: true });
const fixture = {
  encode: encodeCases.map(([name, input]) => ({ name, input, expected: encodeMorse(input) })),
  decode: decodeCases.map(([name, input]) => ({ name, input, expected: decodeMorse(input) })),
};
writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log('Wrote tests/fixtures/examples/morse-code/cases.json');
