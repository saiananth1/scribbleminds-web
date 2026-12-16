// Probe for random-string: replicates the dev-suite.ts branch (lines 552-569)
//   if (slug === 'nanoid-generator' || slug === 'random-string') {
//     const len = Math.max(4, Math.min(128, Number(values.length) || 21));
//     const count = Math.max(1, Math.min(50, Number(values.count) || 5));
//     const mode = String(values.alphabet || 'standard');
//     const alph = mode === 'hex'
//       ? '0123456789abcdef'
//       : mode === 'alnum' || mode === 'alphanumeric'
//         ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
//         : mode === 'lower'
//           ? 'abcdefghijklmnopqrstuvwxyz0123456789'
//           : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
//     const out = Array.from({ length: count }, () => {
//       const rand = new Uint32Array(len);
//       crypto.getRandomValues(rand);
//       return Array.from(rand, (v) => alph[v % alph.length]).join('');
//     });
//     return { meta: `Generated ${count} ID(s) (${len} chars).`, text: out.join('\n') };
//   }
// Registry (src/tools/suite/registry.ts lines 2771-2786):
//   length   number initial 32 min 4 max 128 step 1, label 'String length'
//   count    number initial 5  min 1 max 50  step 1, label 'How many'
//   alphabet select initial 'alphanumeric' values ['alphanumeric','standard','hex'],
//            label 'Charset', NO choices map -> option text is the raw value.
// Output is nondeterministic by design: this probe asserts structure only
// (exact alphabets, lengths, counts, charset membership, meta, clamping),
// never exact generated values.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/tools/suite/dev-suite.ts', 'utf8');
assert.ok(src.includes("slug === 'nanoid-generator' || slug === 'random-string'"), 'branch present');
assert.ok(src.includes('alph[v % alph.length]'), 'modulo mapping present');
assert.ok(src.includes('new Uint32Array(len)'), 'Uint32Array draw present');
assert.ok(!src.slice(src.indexOf("slug === 'random-string'"), src.indexOf("slug === 'random-string'") + 700).includes('Math.random'), 'no Math.random in branch');
console.log('source: branch uses crypto.getRandomValues(Uint32Array) + v % alph.length, no rejection loop, no Math.random');

function alphabetFor(modeRaw) {
  const mode = String(modeRaw || 'standard');
  return mode === 'hex'
    ? '0123456789abcdef'
    : mode === 'alnum' || mode === 'alphanumeric'
      ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
      : mode === 'lower'
        ? 'abcdefghijklmnopqrstuvwxyz0123456789'
        : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
}

function generate(values) {
  const len = Math.max(4, Math.min(128, Number(values.length) || 21));
  const count = Math.max(1, Math.min(50, Number(values.count) || 5));
  const alph = alphabetFor(values.alphabet);
  const out = Array.from({ length: count }, () => {
    const rand = new Uint32Array(len);
    crypto.getRandomValues(rand);
    return Array.from(rand, (v) => alph[v % alph.length]).join('');
  });
  return { meta: `Generated ${count} ID(s) (${len} chars).`, text: out.join('\n'), len, count, alph };
}

// --- Exact alphabets from code ---
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const STANDARD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const HEX = '0123456789abcdef';
const LOWER = 'abcdefghijklmnopqrstuvwxyz0123456789';
assert.equal(alphabetFor('alphanumeric'), ALNUM);
assert.equal(alphabetFor('alnum'), ALNUM);
assert.equal(alphabetFor('standard'), STANDARD);
assert.equal(alphabetFor('hex'), HEX);
assert.equal(alphabetFor('lower'), LOWER, 'processor-only mode, not offered by registry');
assert.equal(alphabetFor(''), STANDARD, 'missing mode falls back to standard branch (else)');
assert.equal(alphabetFor(undefined), STANDARD);
assert.equal(alphabetFor('bogus'), STANDARD, 'any other value falls into else branch');
assert.equal(ALNUM.length, 62);
assert.equal(STANDARD.length, 64);
assert.equal(HEX.length, 16);
assert.equal(LOWER.length, 36);
// Order matters for modulo bias: first remainder indices are favoured.
assert.equal(ALNUM.slice(0, 4), 'ABCD');
assert.equal(STANDARD.slice(-2), '_-');
assert.equal(new Set(ALNUM).size, 62, 'no duplicates / no ambiguous-char exclusion in alnum');
assert.equal(new Set(STANDARD).size, 64);
assert.equal(new Set(HEX).size, 16);
assert.ok(ALNUM.includes('0') && ALNUM.includes('O') && ALNUM.includes('1') && ALNUM.includes('l') && ALNUM.includes('I'), 'ambiguous chars 0/O/1/l/I are kept');
console.log('alphabets exact: alnum=62, standard=64 (_- last), hex=16 lower, lower=36 (unreachable via UI)');

// --- Modulo bias arithmetic (2^32 range, NO rejection in code) ---
const RANGE = 2 ** 32;
for (const [name, n] of [['alphanumeric', 62], ['standard', 64], ['hex', 16], ['lower(processor-only)', 36]]) {
  const rem = RANGE % n;
  const per = Math.floor(RANGE / n);
  const rel = rem === 0 ? 0 : 1 / per;
  console.log(`bias ${name}: 2^32 % ${n} = ${rem}; favoured first ${rem} chars get ${per + 1} vs ${per} values; relative excess ≈ ${rel.toExponential(3)}`);
}
assert.equal(RANGE % 62, 4);
assert.equal(RANGE % 64, 0, 'standard: 64 divides 2^32 exactly -> no modulo bias');
assert.equal(RANGE % 16, 0, 'hex: 16 divides 2^32 exactly -> no modulo bias');
assert.equal(RANGE % 36, 4);
// Byte-range contrast (research context, NOT this code): rejection would need limit 256-(256%62)=248.
assert.equal(256 % 62, 8);
console.log('CRITICAL: code has NO rejection sampling. Bias is zero for standard(64)/hex(16); for alphanumeric(62) only first 4 chars (A-D) get 1 extra value in 2^32. Do not claim rejection/uniformity in guide.');

// --- Length/count clamping and fallbacks (no error thrown in branch) ---
const clampCases = [
  [{ length: 32, count: 5, alphabet: 'alphanumeric' }, 32, 5, 'registry defaults'],
  [{ length: '', count: '', alphabet: 'alphanumeric' }, 21, 5, 'empty -> 21 / 5 (Number("")=0 falsy)'],
  [{ length: 0, count: 0, alphabet: 'alphanumeric' }, 21, 5, 'zero -> 21 / 5, NOT an error'],
  [{ length: 3, count: 1, alphabet: 'hex' }, 4, 1, 'below min clamps to 4'],
  [{ length: 999, count: 999, alphabet: 'hex' }, 128, 50, 'above max clamps to 128 / 50'],
  [{ length: -5, count: -2, alphabet: 'hex' }, 4, 1, 'negative truthy -> clamped to min'],
  [{ length: 4, count: 1, alphabet: 'standard' }, 4, 1, 'minimums'],
  [{ length: 128, count: 50, alphabet: 'standard' }, 128, 50, 'maximums'],
  [{ length: 'abc', count: 'abc', alphabet: 'standard' }, 21, 5, 'NaN -> falsy -> defaults'],
];
for (const [vals, len, count, note] of clampCases) {
  const r = generate(vals);
  assert.equal(r.len, len, note);
  assert.equal(r.count, count, note);
  assert.equal(r.meta, `Generated ${count} ID(s) (${len} chars).`, note);
  const lines = r.text.split('\n');
  assert.equal(lines.length, count, note);
  for (const line of lines) assert.equal(line.length, len, note);
}
console.log('clamping verified:', clampCases.map((c) => c[3]).join('; '));
// Fractional lengths: Uint32Array(len) truncates toward zero for length arg? Array.from length len used in meta vs typed array length may differ.
// Code: meta uses len (float) but Uint32Array(24.5) length is 24. Check behavior to avoid claiming fractional handling in guide.
{
  const r = generate({ length: 24.5, count: 2, alphabet: 'hex' });
  console.log(`fractional length 24.5 -> meta len=${r.len}, actual line length=${r.text.split('\n')[0].length} (Uint32Array truncates)`);
}

// --- Structural invariants over many samples ---
function checkRun(values, label) {
  const r = generate(values);
  const lines = r.text === '' ? [] : r.text.split('\n');
  assert.equal(lines.length, r.count, label);
  const set = new Set(r.alph);
  for (const line of lines) {
    assert.equal(line.length, r.len, `${label} length`);
    for (const ch of line) assert.ok(set.has(ch), `${label} charset membership: ${ch}`);
  }
  assert.equal(r.meta, `Generated ${r.count} ID(s) (${r.len} chars).`);
  return r;
}
for (let i = 0; i < 200; i++) {
  checkRun({ length: 32, count: 5, alphabet: 'alphanumeric' }, 'default alnum');
  checkRun({ length: 24, count: 3, alphabet: 'standard' }, 'standard 24x3');
  checkRun({ length: 24, count: 3, alphabet: 'hex' }, 'hex 24x3');
  checkRun({ length: 4, count: 50, alphabet: 'hex' }, 'hex min/max');
  checkRun({ length: 128, count: 1, alphabet: 'alphanumeric' }, 'alnum max len');
}
console.log('many-sample invariants passed: 1000 runs across settings, length+charset+count+meta all hold');

// Charset-specific negatives
{
  const hex = generate({ length: 64, count: 20, alphabet: 'hex' });
  assert.match(hex.text, /^[0-9a-f\n]+$/, 'hex emits only lowercase 0-9a-f');
  assert.ok(!/[g-zA-Z_-]/.test(hex.text));
  const alnum = generate({ length: 64, count: 20, alphabet: 'alphanumeric' });
  assert.ok(!/[_-]/.test(alnum.text), 'alphanumeric never emits _ or -');
  const stdCandidates = generate({ length: 128, count: 50, alphabet: 'standard' });
  assert.match(stdCandidates.text, /^[A-Za-z0-9_\-\n]+$/, 'standard charset');
  console.log('charset negatives verified (hex lower-only; alnum excludes _-; standard allows _-)');
}

// Every character of each alphabet is reachable in principle (sampling coverage smoke check, not a uniformity claim)
for (const [mode, alph] of [['alphanumeric', ALNUM], ['standard', STANDARD], ['hex', HEX]]) {
  const seen = new Set(generate({ length: 128, count: 50, alphabet: mode }).text.replace(/\n/g, ''));
  console.log(`coverage ${mode}: saw ${seen.size}/${alph.length} distinct chars in 6400 draws`);
}

// --- Landing example-format strings (invented, MUST be labelled example format, not claimed output) ---
const EXAMPLES = {
  alphanumeric24: 'K7mQ2xR9pL4wZ8vN3bT6yH15',
  standard24: 'aB3_K9x-2Lp7Qw8Z4mN6rT5v',
  hex24: '9f2ac41e07bd8635a1c09e4f',
};
const EXAMPLE_LINES = [
  'K7mQ2xR9pL4wZ8vN3bT6yH15',
  'm4T8xK1pR7wZ2vN9bL5qA3dX',
  'X9cV4bN7mQ2wR5tY8uI3oP6a',
];
console.log('example lengths:', Object.fromEntries(Object.entries(EXAMPLES).map(([k, v]) => [k, v.length])));
assert.equal(EXAMPLES.alphanumeric24.length, 24);
assert.match(EXAMPLES.alphanumeric24, /^[A-Za-z0-9]{24}$/);
assert.equal(EXAMPLES.standard24.length, 24);
assert.match(EXAMPLES.standard24, /^[A-Za-z0-9_-]{24}$/);
assert.equal(EXAMPLES.hex24.length, 24);
assert.match(EXAMPLES.hex24, /^[0-9a-f]{24}$/);
for (const line of EXAMPLE_LINES) {
  assert.equal(line.length, 24, `example line length: ${line}`);
  assert.match(line, /^[A-Za-z0-9]{24}$/);
}
assert.equal(new Set(EXAMPLE_LINES).size, 3);
console.log('EXAMPLE_LINES_JSON=' + JSON.stringify(EXAMPLE_LINES));
console.log('EXAMPLES_JSON=' + JSON.stringify(EXAMPLES));
console.log('ALL PROBE CHECKS PASSED');
