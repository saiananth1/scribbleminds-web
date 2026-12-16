// Plain-JS replication of fancyStyles.italic in
// src/tools/suite/text-extras.ts (lines 212-217), dispatched at line 240
// for slug === 'italic-text-generator':
//   italic: (s) => [...s].map((c) => {
//     const code = c.charCodeAt(0);
//     if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + code - 65);
//     if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + code - 97);
//     return c;
//   }).join(''),
// No digit branch, no exception table, no meta/error branch: the result
// is exactly { text: <mapped string> }, so every fixture case below
// carries meta: '' (the constant the workbench renders for absent meta).
// Known quirk carried over faithfully (verified, NOT patched): the naive
// lowercase offset lands 'h' on U+1D455, which Unicode leaves unassigned
// in Mathematical Alphanumeric Symbols. The assigned mathematical
// italic small h is U+210E PLANCK CONSTANT (Letterlike Symbols); this
// processor has no special case for it. Digits 0-9 have no branch and
// pass through unchanged: Unicode defines no mathematical italic digits.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function italic(input) {
  return [...input].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + code - 97);
    return c;
  }).join('');
}

function cps(s) {
  return [...s].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function cp(s) {
  assert.equal([...s].length, 1, `expected a single code point, got ${JSON.stringify(s)}`);
  return [...s][0].codePointAt(0);
}

// --- Spot-character assertions (A, h, a, 5) ---
assert.equal(cp(italic('A')), 0x1d434, 'A -> U+1D434 MATHEMATICAL ITALIC CAPITAL A');
assert.equal(cp(italic('Z')), 0x1d44d, 'Z -> U+1D44D (end of capital range)');
assert.equal(cp(italic('a')), 0x1d44e, 'a -> U+1D44E MATHEMATICAL ITALIC SMALL A');
assert.equal(cp(italic('z')), 0x1d467, 'z -> U+1D467 (end of small range)');
// The h verdict: plain offset, no U+210E exception in the code.
assert.equal(cp(italic('h')), 0x1d455, 'h -> U+1D455 (unassigned slot; code has no U+210E exception)');
assert.notEqual(cp(italic('h')), 0x210e, 'h must NOT be U+210E in this processor');
// Digits: no mathematical italic digits exist, and the code has no digit branch.
assert.equal(cp(italic('5')), 0x0035, '5 -> U+0035 (unchanged plain digit)');
assert.equal(italic('0123456789'), '0123456789', 'full digit range passes through unchanged');
console.log('spot codepoints:');
for (const ch of ['A', 'h', 'a', '5']) {
  const out = italic(ch);
  console.log(`  ${ch} -> JSON ${JSON.stringify(out)} ${cps(out)}`);
}

// --- Full-range assertions ---
const upper = italic('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
assert.deepEqual(
  [...upper].map((c) => c.codePointAt(0)),
  Array.from({ length: 26 }, (_, i) => 0x1d434 + i),
  'A-Z map contiguously from U+1D434',
);
const lower = italic('abcdefghijklmnopqrstuvwxyz');
assert.deepEqual(
  [...lower].map((c) => c.codePointAt(0)),
  Array.from({ length: 26 }, (_, i) => 0x1d44e + i),
  'a-z map contiguously from U+1D44E (h occupying the U+1D455 slot)',
);
assert.equal([...lower][7].codePointAt(0), 0x1d455, '8th lowercase output (h) is U+1D455');
console.log('\nfull A-Z output codepoints:', cps(upper));
console.log('full a-z output codepoints:', cps(lower));

// --- Passthrough / mixed / empty assertions ---
assert.equal(italic(' !?@#:-_.,;'), ' !?@#:-_.,;', 'space and punctuation pass through unchanged');
assert.equal(italic(''), '', 'empty input returns empty text');
assert.equal(italic('   \n\t'), '   \n\t', 'whitespace-only input passes through unchanged');
// Already-italic input (U+1D434) is outside the ASCII ranges: unchanged.
assert.equal(italic('\u{1D434}'), '\u{1D434}', 'already-styled char passes through unchanged');
// Combining acute (U+0301) after a converted letter stays after it.
const combining = italic('a\u0301');
assert.deepEqual([...combining].map((c) => c.codePointAt(0)), [0x1d44e, 0x0301], 'combining mark stays after converted letter');

function show(label, input) {
  const out = italic(input);
  console.log(`\n=== ${label} ===`);
  console.log('input  JSON:', JSON.stringify(input));
  console.log('output JSON:', JSON.stringify(out));
  console.log('output code points:', cps(out));
  return out;
}

// Worked example used in the landing guide. Both lines avoid lowercase
// h so every glyph in the worked output is an assigned character; the
// h verdict is shown in the alphabet showcase and spot-char case.
const workedInput = ['Italic Sale 2026!', 'café au lait: @italic #sale'].join('\n');
show('worked example', workedInput);
show('full uppercase A-Z', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
show('full lowercase a-z', 'abcdefghijklmnopqrstuvwxyz');
show('spot characters A h a 5', 'Aha5');
show('range boundaries AaZz', 'AaZz');
show('full digit range 0123456789', '0123456789');
show('punctuation and spaces passthrough', ' !?@#:-_.,;');
show('unicode passthrough', 'Café Ωμέγα 😀 \u{1D434} a\u0301');
show('spaces tab newline preserved', 'Line one\n\tRoom 2');
show('empty string', '');
show('whitespace only', '   \n\t');

// Mixed sentence (single line) with digits and punctuation, no lowercase h.
show('mixed sentence', 'Chapter 12: italic titles only!');

// --- Description-vs-processor check (registry line 3983) ---
// The registry description sample starts with a MATHEMATICAL
// SANS-SERIF ITALIC capital I (U+1D610), while this processor emits
// MATHEMATICAL ITALIC (serif) U+1D434 for 'I'. Report both; patch neither.
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const registry = readFileSync(join(repoRoot, 'src/tools/suite/registry.ts'), 'utf8');
const descMatch = registry.match(/slug: 'italic-text-generator'[^}]*description: '([^']*)'/);
assert.ok(descMatch, 'italic-text-generator registry description found');
const descSample = [...descMatch[1]].slice(0, 6).join('');
console.log('\nregistry description sample:', JSON.stringify(descSample));
console.log('registry description sample codepoints:', cps(descSample));
console.log('processor output for same letters codepoints:', cps(italic('Italic')));
console.log(
  [...descSample][0].codePointAt(0) !== 0x1d434
    ? 'FLAG: description sample uses sans-serif italic glyphs, processor emits serif mathematical italic.'
    : 'description sample matches processor range.',
);

// --- Write fixture cases (meta constant: processor defines no meta) ---
const caseDefs = [
  ['worked example', workedInput],
  ['full uppercase A-Z', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  ['full lowercase a-z', 'abcdefghijklmnopqrstuvwxyz'],
  ['spot characters A h a 5', 'Aha5'],
  ['range boundaries AaZz', 'AaZz'],
  ['full digit range 0123456789', '0123456789'],
  ['punctuation and spaces passthrough', ' !?@#:-_.,;'],
  ['unicode passthrough', 'Café Ωμέγα 😀 \u{1D434} a\u0301'],
  ['spaces tab newline preserved', 'Line one\n\tRoom 2'],
  ['mixed sentence', 'Chapter 12: italic titles only!'],
  ['empty string', ''],
  ['whitespace only', '   \n\t'],
];
const cases = caseDefs.map(([name, input]) => ({ name, input, expected: italic(input), meta: '' }));
// Cross-check the printed alphabet/worked values against the fixture rows.
assert.equal(cases.find((c) => c.name === 'full uppercase A-Z').expected, upper);
assert.equal(cases.find((c) => c.name === 'full lowercase a-z').expected, lower);

const outDir = join(repoRoot, 'tests/fixtures/examples/italic-text-generator');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, 'cases.json');
writeFileSync(outPath, `${JSON.stringify({ cases }, null, 2)}\n`, 'utf8');
console.log(`\nwrote ${outPath} (${cases.length} cases)`);
console.log('all assertions passed');
