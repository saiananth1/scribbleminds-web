// Verbatim port of the mock-csv processor from
// src/tools/suite/data-extras.ts:
//   toCsv           lines 39-46
//   FIRST/LAST/CITIES/DOMAINS lines 60-63
//   seededRandom    lines 65-71
//   mockRows        lines 73-92
//   mock-csv branch lines 130-138 (count clamp, seed rounding,
//   header row, meta, download filename)
// Run: node .scratch/mock-csv-probe/probe.mjs
// Writes tests/fixtures/examples/mock-csv/cases.json
//
// Hand trace (independent of this port; LCG state = (prev*1664525 +
// 1013904223) mod 2^32, output = state / 2^32), seed 42, state0 = 42:
//   r1: 42*1664525+1013904223 = 1083814273 -> 0.2523451748
//       floor(*20)=5 -> FIRST[5]="Frank"
//   r2: 1083814273*1664525+1013904223 = 1804036966669548
//       mod 2^32 = 378494188 -> 0.0881250454
//       floor(*16)=1 -> LAST[1]="Johnson"   (name "Frank Johnson")
//   r3: ... mod 2^32 = 2479403867 -> 0.5772811982
//       amount = round((10+r3*990)*100)/100 = 581.51 (approx check below)
//   r4: ... mod 2^32 = 955863294 -> 0.2225542660
//       day = 1+floor(r4*28) = 1+6 = 7
//   r5: ... mod 2^32 = 1613448261 -> 0.3756601971
//       floor(*4)=1 -> DOMAINS[1]="mail.org"
//       email "frank.johnson@mail.org"
//   r6: ... mod 2^32 = 110225632 -> 0.0256639048
//       floor(*10)=0 -> CITIES[0]="New York"
//   r7: ... mod 2^32 = 1921058495 -> 0.4472812859
//       >0.35 -> active "true"
//   r8: ... mod 2^32 = 508781842 -> 0.1184600038
//       month = 1+floor(r8*12) = 1+1 = 2 -> created_at "2026-02-07"
//   => row 1: 1,Frank Johnson,frank.johnson@mail.org,New York,581.51,true,2026-02-07
//
// Hand trace, seed 7, state0 = 7 (8 draws, same per-column order):
//   r1: 7*1664525+1013904223 = 1025555898 -> 0.2387808398
//       floor(*20)=4 -> FIRST[4]="Emma"
//   r2: ... mod 2^32 = 3923423697 -> 0.9134932647
//       floor(*16)=14 -> LAST[14]="Ivanov"  (name "Emma Ivanov")
//   r3: ... mod 2^32 = 2630631676 -> 0.6124916663
//       amount = round((10+r3*990)*100)/100 = 616.37 (approx check below)
//   r4: ... mod 2^32 = 3981355051 -> 0.9269814591
//       day = 1+floor(r4*28) = 1+25 = 26
//   r5: ... mod 2^32 = 211918734 -> 0.0493411752
//       floor(*4)=0 -> DOMAINS[0]="example.com"
//       email "emma.ivanov@example.com"
//   r6: ... mod 2^32 = 3675562389 -> 0.8557835568
//       floor(*10)=8 -> CITIES[8]="Seoul"
//   r7: ... mod 2^32 = 1550419440 -> 0.3609851561
//       >0.35 -> active "true"
//   r8: ... mod 2^32 = 228089999 -> 0.0531063413
//       month = 1+floor(r8*12) = 1+0 = 1 -> created_at "2026-01-26"
//   => row 1: 1,Emma Ivanov,emma.ivanov@example.com,Seoul,616.37,true,2026-01-26
//
// Amount cross-checks (exact decimal arithmetic on the traced r3 values):
//   seed 42: 10 + 0.5772811982*990 = 581.508... -> *100 round = 58151 -> 581.51
//   seed 7:  10 + 0.6124916663*990 = 616.366... -> *100 round = 61637 -> 616.37
// The asserts below pin the full CSV text, which fails if either trace
// or the verbatim port drifts.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// --- verbatim port: toCsv (data-extras.ts:39-46) ---
function toCsv(rows, delimiter = ',') {
  return rows
    .map((row) => row.map((val) => {
      const s = String(val ?? '');
      return s.includes(delimiter) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(delimiter))
    .join('\n');
}

// --- verbatim port: banks (data-extras.ts:60-63) ---
const FIRST = ['Alice', 'Bob', 'Carol', 'David', 'Emma', 'Frank', 'Grace', 'Hugo', 'Ivy', 'Jonah', 'Kira', 'Liam', 'Maya', 'Noah', 'Olivia', 'Peter', 'Quinn', 'Rosa', 'Sam', 'Tara'];
const LAST = ['Smith', 'Johnson', 'Garcia', 'Kim', 'Novak', 'Patel', 'Haddad', 'Muller', 'Rossi', 'Dubois', 'Nagy', 'Singh', 'Costa', 'Larsen', 'Ivanov', 'Moreau'];
const CITIES = ['New York', 'Tokyo', 'Berlin', 'Toronto', 'Sydney', 'Lisbon', 'Oslo', 'Nairobi', 'Seoul', 'Austin'];
const DOMAINS = ['example.com', 'mail.org', 'corp.net', 'team.io'];

// --- verbatim port: seededRandom (data-extras.ts:65-71) ---
function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

// --- verbatim port: mockRows (data-extras.ts:73-92) ---
function mockRows(count, rand) {
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const first = FIRST[Math.floor(rand() * FIRST.length)];
    const last = LAST[Math.floor(rand() * LAST.length)];
    const name = `${first} ${last}`;
    const amount = Math.round((10 + rand() * 990) * 100) / 100;
    const day = 1 + Math.floor(rand() * 28);
    rows.push({
      id: i + 1,
      name,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${DOMAINS[Math.floor(rand() * DOMAINS.length)]}`,
      city: CITIES[Math.floor(rand() * CITIES.length)],
      amount,
      active: rand() > 0.35 ? 'true' : 'false',
      created_at: `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    });
  }
  return rows;
}

// --- verbatim port: mock-csv branch (data-extras.ts:130-138) ---
// slug === 'mock-csv' forces format 'csv'; the Blob body is `text`.
function mockCsv(countRaw, seedRaw) {
  const count = Math.max(1, Math.min(500, Math.round(Number(countRaw) || 10)));
  const seed = Math.round(Number(seedRaw) || 42);
  const rows = mockRows(count, seededRandom(seed));
  const headers = Object.keys(rows[0]);
  const text = toCsv([headers, ...rows.map((r) => headers.map((h) => String(r[h])))]);
  return {
    count,
    seed,
    headers,
    text,
    meta: `Generated ${count} mock row(s) (seed ${seed}).`,
    filename: 'mock-data.csv',
    dataRows: count,
  };
}

// Raw seededRandom states for the hand-trace comment cross-check.
function tracedStates(seed, draws) {
  const rand = seededRandom(seed);
  const states = [];
  for (let i = 0; i < draws; i += 1) states.push(Math.round(rand() * 0x100000000));
  return states;
}
assert.deepEqual(tracedStates(42, 8), [
  1083814273, 378494188, 2479403867, 955863294,
  1613448261, 110225632, 1921058495, 508781842,
], 'seed 42 hand-trace states');
assert.deepEqual(tracedStates(7, 8), [
  1025555898, 3923423697, 2630631676, 3981355051,
  211918734, 3675562389, 1550419440, 228089999,
], 'seed 7 hand-trace states');

const HEADER = 'id,name,email,city,amount,active,created_at';

// Case 1: count=3, seed=42 (the worked example).
const case42x3 = mockCsv(3, 42);
const EXPECTED_42_3 = [
  'id,name,email,city,amount,active,created_at',
  '1,Frank Johnson,frank.johnson@mail.org,New York,581.51,true,2026-02-07',
  '2,Rosa Moreau,rosa.moreau@corp.net,Seoul,854.67,true,2026-02-14',
  '3,Carol Moreau,carol.moreau@corp.net,Tokyo,925.31,true,2026-04-25',
].join('\n');
assert.equal(case42x3.text.split('\n')[0], HEADER, 'header line, seed 42');
assert.equal(case42x3.text, EXPECTED_42_3, 'exact CSV, count=3 seed=42');
assert.equal(case42x3.meta, 'Generated 3 mock row(s) (seed 42).');
assert.equal(case42x3.filename, 'mock-data.csv');
assert.equal(case42x3.text.endsWith('\n'), false, 'no trailing LF');
assert.equal(case42x3.text.includes('\r'), false, 'LF only, no CRLF');
// Hand-traced first row must be the first data line.
assert.equal(case42x3.text.split('\n')[1],
  '1,Frank Johnson,frank.johnson@mail.org,New York,581.51,true,2026-02-07');

// Case 2: count=2, seed=7.
const case7x2 = mockCsv(2, 7);
const EXPECTED_7_2 = [
  'id,name,email,city,amount,active,created_at',
  '1,Emma Ivanov,emma.ivanov@example.com,Seoul,616.37,true,2026-01-26',
  '2,Bob Moreau,bob.moreau@mail.org,Lisbon,973.08,true,2026-10-15',
].join('\n');
assert.equal(case7x2.text, EXPECTED_7_2, 'exact CSV, count=2 seed=7');
assert.equal(case7x2.meta, 'Generated 2 mock row(s) (seed 7).');
assert.equal(case7x2.text.split('\n')[1],
  '1,Emma Ivanov,emma.ivanov@example.com,Seoul,616.37,true,2026-01-26');

// Determinism: same seed+count -> identical text across independent runs.
assert.equal(mockCsv(3, 42).text, case42x3.text, 'determinism 42/3');
assert.equal(mockCsv(2, 7).text, case7x2.text, 'determinism 7/2');
// Prefix property: more rows with the same seed do not change earlier rows
// (the stream is consumed row by row, 8 draws per row).
assert.equal(
  case42x3.text.split('\n').slice(0, 3).join('\n'),
  mockCsv(2, 42).text,
  'count=2 seed=42 is the first two data rows of count=3 seed=42',
);
// Different seed -> different data (sanity, not a guarantee of inequality
// for every pair; pinned for these two seeds).
assert.notEqual(mockCsv(3, 43).text, case42x3.text, 'seed 43 differs');

// Count clamps (data-extras.ts:131):
//   count = Math.max(1, Math.min(500, Math.round(Number(count) || 10)))
const clampCases = [];
function expectCount(rawCount, expectedCount, note) {
  const got = mockCsv(rawCount, 42);
  assert.equal(got.count, expectedCount, `count ${rawCount} -> ${expectedCount} (${note})`);
  assert.equal(got.dataRows, expectedCount);
  assert.equal(got.text.split('\n').length, expectedCount + 1, 'header + data rows');
  clampCases.push({ input: rawCount, count: expectedCount, meta: got.meta, note });
}
expectCount(0, 10, '0 is falsy -> || 10');
expectCount('', 10, 'empty -> Number("")=0 -> || 10');
expectCount(-5, 1, 'negative clamps to 1');
expectCount(9999, 500, 'huge clamps to 500');
expectCount(2.6, 3, 'fractional rounds');
expectCount(2.4, 2, 'fractional rounds down');
expectCount(1, 1, 'minimum');
expectCount(10, 10, 'registry initial');

// Seed handling (data-extras.ts:132 + seededRandom:66):
//   seed = Math.round(Number(values.seed) || 42)
//   state = seed >>> 0 || 1
const seedCases = [];
function expectSeed(rawSeed, expectedSeed, expectedState0, note) {
  const got = mockCsv(2, rawSeed);
  assert.equal(got.seed, expectedSeed, `seed ${rawSeed} -> ${expectedSeed} (${note})`);
  assert.equal(((expectedSeed >>> 0) || 1), expectedState0, 'initial LCG state');
  seedCases.push({
    input: rawSeed, seed: expectedSeed, state0: expectedState0, meta: got.meta, note,
    text: got.text,
  });
}
expectSeed(42, 42, 42, 'registry initial');
expectSeed(0, 42, 42, '0 is falsy -> || 42 in the processor');
expectSeed('', 42, 42, 'empty -> 42');
expectSeed(-7, -7, 4294967289, 'negative survives processor; >>>0 wraps to 2^32-7');
expectSeed(7.6, 8, 8, 'fractional rounds in the processor');
expectSeed(7.4, 7, 7, 'fractional rounds down');
// Direct seededRandom(0) (unreachable through the processor, which maps
// 0 -> 42 first) would fall back to state 1 via `seed >>> 0 || 1`.
assert.equal((0 >>> 0) || 1, 1, 'seededRandom(0) direct fallback state is 1');
assert.equal(mockCsv(2, 0).text, mockCsv(2, 42).text, 'processor seed 0 replays seed 42');
assert.equal(mockCsv(2, 7.6).text, mockCsv(2, 8).text, 'processor rounds seed before generating');

// CSV rendering checks on generated values: no bank value contains a comma,
// quote or newline, so no field is quoted in any generated dataset; the
// toCsv quoting rule is still ported verbatim and exercised directly.
assert.equal(case42x3.text.includes('"'), false, 'no quoting needed for bank values');
assert.equal(toCsv([['a,b', 'say "hi"', 'x\ny', 'plain']]),
  '"a,b","say ""hi""","x\ny",plain', 'toCsv quoting rule (verbatim)');
// Amounts are String(number): a trailing zero is not padded.
assert.match(EXPECTED_42_3, /\d+\.\d{2}/, 'two-decimal amount in worked example');

// Byte lengths for the fixture record.
const bytes = (s) => Buffer.byteLength(s, 'utf8');

const fixture = {
  source: 'src/tools/suite/data-extras.ts seededRandom:65, mockRows:73, toCsv:39, mock-csv branch:130-138; registry.ts:3921 (count initial 10, seed initial 42)',
  headers: case42x3.headers,
  filename: case42x3.filename,
  cases: [
    {
      name: 'count 3 seed 42 (worked example)',
      input: { count: 3, seed: 42 },
      meta: case42x3.meta,
      text: case42x3.text,
      bytes: bytes(case42x3.text),
      endsWithLf: case42x3.text.endsWith('\n'),
    },
    {
      name: 'count 2 seed 7',
      input: { count: 2, seed: 7 },
      meta: case7x2.meta,
      text: case7x2.text,
      bytes: bytes(case7x2.text),
      endsWithLf: case7x2.text.endsWith('\n'),
    },
  ],
  determinism: {
    rerunIdentical: true,
    prefixProperty: 'count=2 seed=42 text equals the first three lines of count=3 seed=42',
    seedZeroReplays42: mockCsv(2, 0).text === mockCsv(2, 42).text,
  },
  clamps: clampCases,
  seeds: seedCases.map(({ text, ...rest }) => ({ ...rest, bytes: bytes(text) })),
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outPath = join(root, 'tests', 'fixtures', 'examples', 'mock-csv', 'cases.json');
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');

console.log('count=3 seed=42:');
console.log(case42x3.text);
console.log(`meta: ${case42x3.meta} | bytes=${bytes(case42x3.text)}`);
console.log('count=2 seed=7:');
console.log(case7x2.text);
console.log(`meta: ${case7x2.meta} | bytes=${bytes(case7x2.text)}`);
console.log('clamps:', clampCases.map((c) => `${c.input}->${c.count}`).join(' '));
console.log('seeds:', seedCases.map((c) => `${c.input}->${c.seed} (state ${c.state0})`).join(' '));
console.log(`wrote ${outPath}`);
console.log('all assertions passed');
