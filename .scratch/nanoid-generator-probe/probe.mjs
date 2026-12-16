// Probe for nanoid-generator: replicates the dev-suite.ts branch verbatim
// (src/tools/suite/dev-suite.ts lines 552-569, shared with random-string):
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
// Registry (src/tools/suite/registry.ts lines 2756-2769):
//   length   number initial 21 min 4 max 128 step 1, label 'ID length'
//   count    number initial 8  min 1 max 50  step 1, label 'Quantity'
//   alphabet select initial 'standard' values ['standard','alphanumeric','hex'],
//            label 'Character set', choices map:
//            standard -> 'URL-safe (-_A-Za-z0-9)',
//            alphanumeric -> 'Alphanumeric', hex -> 'Hexadecimal'.
// Output is nondeterministic by design: this probe asserts structure only
// (exact alphabets, lengths, counts, charset membership, meta, clamping),
// never exact generated values.
//
// ENTROPY (hand-derived, bits = length * log2(alphabetSize)):
//   log2(64) = 6 exactly (2^6 = 64), so a standard ID carries 6 bits/char:
//     default 21 chars -> 21 * 6 = 126 bits.
//   log2(16) = 4 exactly (2^4 = 16), so a hex ID carries 4 bits/char:
//     default 21 chars -> 21 * 4 = 84 bits.
//   log2(62) = ln(62)/ln(2) ~= 4.127134385.../0.693147181... ~= 5.95419631,
//     so an alphanumeric ID carries ~5.954 bits/char:
//     default 21 chars -> 21 * 5.95419631 ~= 125.038 bits.
//   Short IDs collapse fast: 8-char standard = 8 * 6 = 48 bits;
//     8-char hex = 8 * 4 = 32 bits. Length and alphabet are the whole
//     entropy budget; Quantity only controls how many lines are drawn.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('src/tools/suite/dev-suite.ts', 'utf8');
assert.ok(src.includes("slug === 'nanoid-generator' || slug === 'random-string'"), 'branch present');
assert.ok(src.includes('alph[v % alph.length]'), 'modulo mapping present');
assert.ok(src.includes('new Uint32Array(len)'), 'Uint32Array draw present');
assert.ok(src.includes('crypto.getRandomValues(rand)'), 'crypto.getRandomValues present');
assert.ok(!src.slice(src.indexOf("slug === 'nanoid-generator'"), src.indexOf("slug === 'nanoid-generator'") + 900).includes('Math.random'), 'no Math.random in branch');
console.log('source: branch uses crypto.getRandomValues(Uint32Array) + v % alph.length, no rejection loop, no Math.random, no fallback');

const reg = readFileSync('src/tools/suite/registry.ts', 'utf8');
for (const needle of [
  "slug: 'nanoid-generator'",
  'Generate NanoIDs',
  'crypto.getRandomValues',
  "label: 'ID length'",
  "label: 'Quantity'",
  "label: 'Character set'",
  'URL-safe (-_A-Za-z0-9)',
]) {
  assert.ok(reg.includes(needle), `registry contains: ${needle}`);
}
console.log('registry: NanoID Bulk Generator / Generate NanoIDs / ID length 21 (4-128) / Quantity 8 (1-50) / Character set standard (URL-safe (-_A-Za-z0-9))');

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
assert.equal(alphabetFor('standard'), STANDARD);
assert.equal(alphabetFor('alphanumeric'), ALNUM);
assert.equal(alphabetFor('alnum'), ALNUM, 'processor alias, not offered by registry');
assert.equal(alphabetFor('hex'), HEX);
assert.equal(alphabetFor(''), STANDARD, 'missing mode falls back to standard branch (else)');
assert.equal(alphabetFor(undefined), STANDARD);
assert.equal(alphabetFor('bogus'), STANDARD, 'any other value falls into else branch');
assert.equal(ALNUM.length, 62);
assert.equal(STANDARD.length, 64);
assert.equal(HEX.length, 16);
assert.equal(STANDARD.slice(-2), '_-');
assert.equal(new Set(STANDARD).size, 64);
assert.equal(new Set(ALNUM).size, 62);
assert.equal(new Set(HEX).size, 16);
console.log('alphabets exact: standard=64 (A-Za-z0-9 then _-), alphanumeric=62, hex=16 lowercase');

// --- Entropy derivation checks (bits = length * log2(size)) ---
assert.equal(Math.log2(64), 6);
assert.equal(Math.log2(16), 4);
assert.ok(Math.abs(Math.log2(62) - 5.95419631) < 1e-6, `log2(62)=${Math.log2(62)}`);
assert.equal(21 * Math.log2(64), 126, 'default standard ID = 126 bits');
assert.equal(21 * Math.log2(16), 84, 'default-length hex ID = 84 bits');
assert.ok(Math.abs(21 * Math.log2(62) - 125.03812251) < 1e-4, 'default-length alphanumeric ~= 125.04 bits');
assert.equal(8 * Math.log2(64), 48, '8-char standard = 48 bits');
console.log('entropy: 21ch standard=126 bits, alphanumeric~=125.04 bits, hex=84 bits; 8ch standard=48 bits');

// --- Modulo bias arithmetic (2^32 range, NO rejection in code) ---
const RANGE = 2 ** 32;
assert.equal(RANGE % 64, 0, 'standard: 64 divides 2^32 exactly -> no modulo remainder');
assert.equal(RANGE % 16, 0, 'hex: 16 divides 2^32 exactly -> no modulo remainder');
assert.equal(RANGE % 62, 4, 'alphanumeric: remainder 4, first 4 chars (A-D) favoured by ~1 in 69M');
console.log('CRITICAL: code has NO rejection sampling. Zero remainder for standard/hex; alphanumeric indices 0-3 get one extra raw value. Do not claim rejection/uniformity in guide.');

// --- Length/count clamping and fallbacks (branch throws no error) ---
const clampCases = [
  [{ length: 21, count: 8, alphabet: 'standard' }, 21, 8, 'registry defaults'],
  [{ length: '', count: '', alphabet: 'standard' }, 21, 5, 'empty -> 21 / 5 (Number("")=0 falsy; NOTE count fallback 5 differs from registry initial 8)'],
  [{ length: 0, count: 0, alphabet: 'standard' }, 21, 5, 'zero -> 21 / 5, NOT an error'],
  [{ length: 3, count: 1, alphabet: 'standard' }, 4, 1, 'length 3 clamps to 4'],
  [{ length: 200, count: 1, alphabet: 'hex' }, 128, 1, 'length 200 clamps to 128'],
  [{ length: 999, count: 99, alphabet: 'hex' }, 128, 50, 'above max clamps to 128 / 50'],
  [{ length: -5, count: -2, alphabet: 'hex' }, 4, 1, 'negative truthy -> clamped to min'],
  [{ length: 'abc', count: 'abc', alphabet: 'standard' }, 21, 5, 'NaN -> falsy -> defaults'],
  [{ length: 4, count: 1, alphabet: 'hex' }, 4, 1, 'minimums'],
  [{ length: 128, count: 50, alphabet: 'standard' }, 128, 50, 'maximums'],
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
// Fractional lengths: the typed-array length truncates (24.5 -> 24-char
// lines) while the meta line still prints the untruncated value.
{
  const r = generate({ length: 24.5, count: 2, alphabet: 'hex' });
  assert.equal(r.text.split('\n')[0].length, 24, 'Uint32Array(24.5) truncates to 24 chars');
  assert.equal(r.meta, 'Generated 2 ID(s) (24.5 chars).', 'meta prints the untruncated length');
  console.log(`fractional 24.5 -> 24-char lines, meta "Generated 2 ID(s) (24.5 chars)." (use whole numbers)`);
}

// --- Structural invariants over many runs (never exact values) ---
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
  checkRun({ length: 21, count: 8, alphabet: 'standard' }, 'defaults standard 21x8');
  checkRun({ length: 21, count: 8, alphabet: 'alphanumeric' }, 'alnum 21x8');
  checkRun({ length: 21, count: 8, alphabet: 'hex' }, 'hex 21x8');
  checkRun({ length: 4, count: 50, alphabet: 'hex' }, 'hex min/max');
  checkRun({ length: 128, count: 1, alphabet: 'standard' }, 'standard max len');
}
console.log('many-sample invariants passed: 1000 runs across settings, length+charset+count+meta all hold');

// Charset-specific negatives
{
  const hex = generate({ length: 64, count: 20, alphabet: 'hex' });
  assert.match(hex.text, /^[0-9a-f\n]+$/, 'hex emits only lowercase 0-9a-f');
  assert.ok(!/[g-zA-Z_-]/.test(hex.text));
  const alnum = generate({ length: 64, count: 20, alphabet: 'alphanumeric' });
  assert.ok(!/[_-]/.test(alnum.text), 'alphanumeric never emits _ or -');
  const std = generate({ length: 128, count: 50, alphabet: 'standard' });
  assert.match(std.text, /^[A-Za-z0-9_\-\n]+$/, 'standard charset');
  console.log('charset negatives verified (hex lower-only; alnum excludes _-; standard allows _-)');
}

// Every character of each alphabet is reachable in principle (coverage smoke
// check over 6400 draws, not a uniformity claim).
for (const [mode, alph] of [['standard', STANDARD], ['alphanumeric', ALNUM], ['hex', HEX]]) {
  const seen = new Set(generate({ length: 128, count: 50, alphabet: mode }).text.replace(/\n/g, ''));
  console.log(`coverage ${mode}: saw ${seen.size}/${alph.length} distinct chars in 6400 draws`);
}

// --- Landing sample-format strings (INVENTED, must be labelled SAMPLE, never
// claimed output: a real run draws fresh characters every time) ---
const SAMPLE_LINES = [
  'K7mQ2xR9pL4wZ8vN3bT6y',
  'aB3_K9x-2Lp7Qw8Z4mN6r',
  'm4T8xK1pR7wZ2vN9bL5qA',
];
for (const line of SAMPLE_LINES) {
  assert.equal(line.length, 21, `sample line length: ${line}`);
  assert.match(line, /^[A-Za-z0-9_-]{21}$/, 'sample membership: standard set');
}
assert.equal(new Set(SAMPLE_LINES).size, 3);
assert.ok(SAMPLE_LINES.some((l) => l.includes('_')) && SAMPLE_LINES.some((l) => l.includes('-')), 'sample shows _ and -');
console.log('SAMPLE_LINES_JSON=' + JSON.stringify(SAMPLE_LINES));

// --- Fixture book: structural expectations + one sample block (marked sample) ---
const book = {
  note: "Structural cases only. Output is nondeterministic by design, so no case stores generated values. Each case stores the typed field values plus the exact meta line, line count, per-line length and per-line charset pattern the shared nanoid-generator/random-string branch in src/tools/suite/dev-suite.ts (lines 552-569) guarantees. Expectations were verified by replicating that branch with Node crypto.getRandomValues in .scratch/nanoid-generator-probe/probe.mjs. The branch throws no errors: empty/zero length falls back to 21, empty/zero count to 5 (note: count fallback 5 differs from this tool's registry initial 8), and other out-of-range values clamp to length 4-128 / count 1-50. 'pattern' is an anchored per-line regular expression source.",
  sample: {
    note: 'SAMPLE ONLY: invented format illustration for ID length 21, Quantity 3, Character set standard. Never a claimed or stable output; a real run draws fresh characters every time.',
    input: { length: '21', count: '3', alphabet: 'standard' },
    meta: 'Generated 3 ID(s) (21 chars).',
    lines: SAMPLE_LINES,
  },
  cases: [
    {
      name: 'registry defaults',
      input: { length: '21', count: '8', alphabet: 'standard' },
      expected: { meta: 'Generated 8 ID(s) (21 chars).', lines: 8, lineLength: 21, pattern: '^[A-Za-z0-9_-]{21}$' },
      error: null,
      live: true,
    },
    {
      name: 'alphanumeric 21 by 8',
      input: { length: '21', count: '8', alphabet: 'alphanumeric' },
      expected: { meta: 'Generated 8 ID(s) (21 chars).', lines: 8, lineLength: 21, pattern: '^[A-Za-z0-9]{21}$' },
      error: null,
      live: true,
    },
    {
      name: 'hex 21 by 8',
      input: { length: '21', count: '8', alphabet: 'hex' },
      expected: { meta: 'Generated 8 ID(s) (21 chars).', lines: 8, lineLength: 21, pattern: '^[0-9a-f]{21}$' },
      error: null,
      live: true,
    },
    {
      name: 'minimum length and count',
      input: { length: '4', count: '1', alphabet: 'hex' },
      expected: { meta: 'Generated 1 ID(s) (4 chars).', lines: 1, lineLength: 4, pattern: '^[0-9a-f]{4}$' },
      error: null,
      live: true,
    },
    {
      name: 'maximum length',
      input: { length: '128', count: '2', alphabet: 'alphanumeric' },
      expected: { meta: 'Generated 2 ID(s) (128 chars).', lines: 2, lineLength: 128, pattern: '^[A-Za-z0-9]{128}$' },
      error: null,
      live: true,
    },
    {
      name: 'above maximum clamps instead of refusing',
      input: { length: '200', count: '99', alphabet: 'hex' },
      expected: { meta: 'Generated 50 ID(s) (128 chars).', lines: 50, lineLength: 128, pattern: '^[0-9a-f]{128}$' },
      error: null,
      live: true,
    },
    {
      name: 'below minimum clamps instead of refusing',
      input: { length: '3', count: '1', alphabet: 'standard' },
      expected: { meta: 'Generated 1 ID(s) (4 chars).', lines: 1, lineLength: 4, pattern: '^[A-Za-z0-9_-]{4}$' },
      error: null,
      live: true,
    },
    {
      name: 'empty length and count fall back to 21 and 5',
      input: { length: '', count: '', alphabet: 'standard' },
      expected: { meta: 'Generated 5 ID(s) (21 chars).', lines: 5, lineLength: 21, pattern: '^[A-Za-z0-9_-]{21}$' },
      error: null,
      live: true,
    },
    {
      name: 'zero length and count fall back to 21 and 5',
      input: { length: '0', count: '0', alphabet: 'alphanumeric' },
      expected: { meta: 'Generated 5 ID(s) (21 chars).', lines: 5, lineLength: 21, pattern: '^[A-Za-z0-9]{21}$' },
      error: null,
      live: true,
    },
  ],
};
// Fixture cross-check: every live case replays through generate() structurally.
for (const c of book.cases) {
  if (!c.live) continue;
  const r = generate(c.input);
  assert.equal(r.meta, c.expected.meta, c.name);
  const lines = r.text.split('\n');
  assert.equal(lines.length, c.expected.lines, c.name);
  const pattern = new RegExp(c.expected.pattern);
  for (const line of lines) {
    assert.equal(line.length, c.expected.lineLength, c.name);
    assert.match(line, pattern, c.name);
  }
}
console.log('fixture cross-check passed for all live cases');

mkdirSync('tests/fixtures/examples/nanoid-generator', { recursive: true });
writeFileSync('tests/fixtures/examples/nanoid-generator/cases.json', JSON.stringify(book, null, 2) + '\n');
console.log('wrote tests/fixtures/examples/nanoid-generator/cases.json');
console.log('ALL PROBE CHECKS PASSED');
