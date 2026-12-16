// Probe for mock-json (src/tools/suite/dev-extras.ts mock-json branch,
// lines 548-560; num helper lines 96-99; registry line 3947).
//
// VERDICT (from code): there is NO Math.random and NO seededRandom in this
// branch, and no seed field. Every field is a fixed formula of the record
// index i (0-based):
//   id         i + 1
//   name       "User " + (i + 1)
//   email      "user" + (i + 1) + "@example.com"
//   active     i % 3 !== 2            (true, true, false, repeating)
//   score      Math.round(50 + ((i * 37) % 50))   integer 50..99
//   created_at new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)
//              YYYY-MM-DD in UTC; first record is today (UTC), each next
//              record is one day earlier.
// So the same count run twice on the same UTC day is byte-identical; run on
// a later UTC day, only created_at changes (every value moves by the day
// gap) while id/name/email/active/score stay exactly the same.
//
// The port below is verbatim except that `Date.now()` is passed in as
// `nowMs` so exact frozen expectations can be asserted. The live spec
// recomputes the expected text from the current UTC date instead.

import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// dev-extras.ts lines 96-99, verbatim.
function makeNum(values) {
  return (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
}

// dev-extras.ts lines 548-560, verbatim except Date.now() -> nowMs.
function generate(values, nowMs = Date.now()) {
  const num = makeNum(values);
  const count = Math.max(1, Math.min(200, Math.round(num('count', 5))));
  const out = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `User ${i + 1}`,
    email: `user${i + 1}@example.com`,
    active: i % 3 !== 2,
    score: Math.round(50 + ((i * 37) % 50)),
    created_at: new Date(nowMs - i * 86_400_000).toISOString().slice(0, 10),
  }));
  const text = JSON.stringify(out, null, 2);
  return { meta: `Generated ${count} mock record(s).`, text, format: 'json', count, rows: out };
}

const FROZEN = Date.parse('2026-12-15T12:34:56.789Z');

// Hand-derived exact expectations (from the formulas above, frozen now).
const expected3 = [
  '[',
  '  {',
  '    "id": 1,',
  '    "name": "User 1",',
  '    "email": "user1@example.com",',
  '    "active": true,',
  '    "score": 50,',
  '    "created_at": "2026-12-15"',
  '  },',
  '  {',
  '    "id": 2,',
  '    "name": "User 2",',
  '    "email": "user2@example.com",',
  '    "active": true,',
  '    "score": 87,',
  '    "created_at": "2026-12-14"',
  '  },',
  '  {',
  '    "id": 3,',
  '    "name": "User 3",',
  '    "email": "user3@example.com",',
  '    "active": false,',
  '    "score": 74,',
  '    "created_at": "2026-12-13"',
  '  }',
  ']',
].join('\n');

const expected5 = [
  '[',
  '  {',
  '    "id": 1,',
  '    "name": "User 1",',
  '    "email": "user1@example.com",',
  '    "active": true,',
  '    "score": 50,',
  '    "created_at": "2026-12-15"',
  '  },',
  '  {',
  '    "id": 2,',
  '    "name": "User 2",',
  '    "email": "user2@example.com",',
  '    "active": true,',
  '    "score": 87,',
  '    "created_at": "2026-12-14"',
  '  },',
  '  {',
  '    "id": 3,',
  '    "name": "User 3",',
  '    "email": "user3@example.com",',
  '    "active": false,',
  '    "score": 74,',
  '    "created_at": "2026-12-13"',
  '  },',
  '  {',
  '    "id": 4,',
  '    "name": "User 4",',
  '    "email": "user4@example.com",',
  '    "active": true,',
  '    "score": 61,',
  '    "created_at": "2026-12-12"',
  '  },',
  '  {',
  '    "id": 5,',
  '    "name": "User 5",',
  '    "email": "user5@example.com",',
  '    "active": true,',
  '    "score": 98,',
  '    "created_at": "2026-12-11"',
  '  }',
  ']',
].join('\n');

const KEYS = ['id', 'name', 'email', 'active', 'score', 'created_at'];

function assertStructure(result, label) {
  for (let i = 0; i < result.rows.length; i += 1) {
    const r = result.rows[i];
    assert.deepEqual(Object.keys(r), KEYS, `${label} record ${i} key order`);
    assert.equal(r.id, i + 1, `${label} record ${i} id`);
    assert.equal(r.name, `User ${i + 1}`, `${label} record ${i} name`);
    assert.equal(r.email, `user${i + 1}@example.com`, `${label} record ${i} email`);
    assert.equal(typeof r.active, 'boolean', `${label} record ${i} active type`);
    assert.equal(r.active, i % 3 !== 2, `${label} record ${i} active pattern`);
    assert.ok(Number.isInteger(r.score), `${label} record ${i} score integer`);
    assert.ok(r.score >= 50 && r.score <= 99, `${label} record ${i} score range 50..99`);
    assert.equal(r.score, 50 + ((i * 37) % 50), `${label} record ${i} score formula`);
    assert.match(r.created_at, /^\d{4}-\d{2}-\d{2}$/, `${label} record ${i} created_at format`);
    const expectedDate = new Date(FROZEN - i * 86_400_000).toISOString().slice(0, 10);
    assert.equal(r.created_at, expectedDate, `${label} record ${i} created_at value`);
    if (i > 0) {
      const prev = Date.parse(`${result.rows[i - 1].created_at}T00:00:00Z`);
      const cur = Date.parse(`${r.created_at}T00:00:00Z`);
      assert.equal(prev - cur, 86_400_000, `${label} record ${i} created_at steps back one day`);
    }
  }
  assert.equal(result.text, JSON.stringify(result.rows, null, 2), `${label} two-space JSON`);
  assert.ok(!result.text.endsWith('\n'), `${label} no trailing newline`);
  assert.equal(result.meta, `Generated ${result.count} mock record(s).`, `${label} meta`);
}

// Exact frozen assertions.
const r3 = generate({ count: '3' }, FROZEN);
assert.equal(r3.count, 3);
assert.equal(r3.text, expected3, 'count=3 frozen exact text');
assert.equal(r3.meta, 'Generated 3 mock record(s).');
assertStructure(r3, 'count=3');

const r5 = generate({ count: '5' }, FROZEN);
assert.equal(r5.count, 5);
assert.equal(r5.text, expected5, 'count=5 frozen exact text');
assertStructure(r5, 'count=5');

// Determinism with a frozen instant: repeat runs are byte-identical.
assert.equal(generate({ count: 3 }, FROZEN).text, r3.text, 'same frozen instant repeats exactly');
// Same-day vs next-day: one day later only created_at moves.
const nextDay = generate({ count: 3 }, FROZEN + 86_400_000);
for (let i = 0; i < 3; i += 1) {
  assert.equal(nextDay.rows[i].id, r3.rows[i].id);
  assert.equal(nextDay.rows[i].name, r3.rows[i].name);
  assert.equal(nextDay.rows[i].email, r3.rows[i].email);
  assert.equal(nextDay.rows[i].active, r3.rows[i].active);
  assert.equal(nextDay.rows[i].score, r3.rows[i].score);
  assert.equal(
    Date.parse(`${nextDay.rows[i].created_at}T00:00:00Z`) - Date.parse(`${r3.rows[i].created_at}T00:00:00Z`),
    86_400_000,
    `next-day record ${i} created_at shifts by one day`,
  );
}

// Clamp / rounding / fallback rules, hand-derived from
// Math.max(1, Math.min(200, Math.round(num('count', 5)))) and
// num: Number(values[k]) if finite else 5.
const clampCasesRaw = [
  { name: 'count 1', input: { count: '1' }, expectedCount: 1, live: true },
  { name: 'count 3', input: { count: '3' }, expectedCount: 3, live: true },
  { name: 'count 5 default value', input: { count: '5' }, expectedCount: 5, live: true },
  { name: 'count 0 clamps to 1', input: { count: '0' }, expectedCount: 1, live: true },
  { name: 'count 201 clamps to 200', input: { count: '201' }, expectedCount: 200, live: false, liveMode: 'meta only live: 200 records exceed the 600-line on-screen preview, so the full text is not asserted from the preview' },
  { name: 'count 999 clamps to 200', input: { count: '999' }, expectedCount: 200, live: false, liveMode: 'meta only live: 200 records exceed the 600-line on-screen preview, so the full text is not asserted from the preview' },
  { name: 'fractional 2.5 rounds to 3 (processor only)', input: { count: '2.5' }, expectedCount: 3, live: false },
  { name: 'fractional 2.4 rounds to 2 (processor only)', input: { count: '2.4' }, expectedCount: 2, live: false },
  { name: 'negative -5 clamps to 1 (processor only)', input: { count: '-5' }, expectedCount: 1, live: false },
  { name: 'empty count resolves to 0 then clamps to 1 (processor only)', input: { count: '' }, expectedCount: 1, live: false },
  { name: 'non-numeric count falls back to 5 (processor only)', input: { count: 'abc' }, expectedCount: 5, live: false },
  { name: 'missing count falls back to 5 (processor only)', input: {}, expectedCount: 5, live: false },
];

const cases = clampCasesRaw.map((entry) => {
  const result = generate(entry.input, FROZEN);
  assert.equal(result.count, entry.expectedCount, `${entry.name} count`);
  assert.equal(result.rows.length, entry.expectedCount, `${entry.name} length`);
  assertStructure(result, entry.name);
  return {
    name: entry.name,
    input: { count: entry.input.count ?? '' },
    expectedCount: entry.expectedCount,
    meta: result.meta,
    live: entry.live,
    liveMode: entry.liveMode ?? (entry.live
      ? 'exact text recomputed for the current UTC date (created_at is Date.now()-based)'
      : 'processor only (not replayed through the spinbutton)'),
  };
});

// Structural sweep over many counts with the frozen instant.
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 50, 99, 100, 199, 200]) {
  assertStructure(generate({ count: String(n) }, FROZEN), `sweep ${n}`);
}

const book = {
  note: 'mock-json branch in src/tools/suite/dev-extras.ts lines 548-560 (registry line 3947, num helper lines 96-99). No Math.random, no seed field and no seededRandom: every field is a fixed formula of the record index i. id=i+1, name="User "+(i+1), email="user"+(i+1)+"@example.com", active=i%3!==2 (true,true,false repeating), score=50+((i*37)%50) integer 50..99, created_at=new Date(now-i*86400000).toISOString().slice(0,10) (YYYY-MM-DD UTC, first record today, each next one day earlier). Count is Math.max(1, Math.min(200, Math.round(num(count,5)))): 0/negative clamp to 1, 201+ clamp to 200, fractional rounds, non-finite/missing falls back to 5, empty string resolves to 0 then clamps to 1. Output is JSON.stringify(rows,null,2) with no trailing newline; meta is "Generated <clamped count> mock record(s)."; no downloads field. Same count on the same UTC day is byte-identical; on a later UTC day only created_at shifts. exactFrozenCases are exact for frozenNowIso; live cases recompute the exact expected text from the current UTC date. There is no user-supplied schema: the registry description "Synthetic JSON records from a schema." refers to this fixed internal shape, which the user cannot change. This branch does not use mockRows/seededRandom from data-extras.ts (those serve mock-csv/mock-data-generator with a different schema).',
  frozenNowIso: '2026-12-15T12:34:56.789Z',
  frozenNowDate: '2026-12-15',
  workedExample: {
    marked: 'exact for the stated frozen date',
    name: 'count 3 with today (UTC) 2026-12-15',
    input: { count: '3' },
    expectedCount: 3,
    text: expected3,
    meta: 'Generated 3 mock record(s).',
  },
  exactFrozenCases: [
    {
      name: 'count 3 frozen exact',
      input: { count: '3' },
      expectedCount: 3,
      expectedText: expected3,
      meta: 'Generated 3 mock record(s).',
    },
    {
      name: 'count 5 frozen exact',
      input: { count: '5' },
      expectedCount: 5,
      expectedText: expected5,
      meta: 'Generated 5 mock record(s).',
    },
  ],
  cases,
  schema: {
    keys: KEYS,
    rules: {
      id: 'integer i+1, starting at 1',
      name: 'string "User " + (i+1)',
      email: 'string "user" + (i+1) + "@example.com"',
      active: 'boolean i%3!==2 (true, true, false, repeating)',
      score: 'integer 50+((i*37)%50), range 50..99; first values 50, 87, 74, 61, 98',
      created_at: 'string YYYY-MM-DD (UTC): today minus i days',
    },
    scoreRange: [50, 99],
    activePattern: [true, true, false],
    countClamp: 'Math.max(1, Math.min(200, Math.round(num(count, 5))))',
    output: 'JSON array pretty-printed with two-space indent, no trailing newline',
  },
};

const outPath = new URL('../../tests/fixtures/examples/mock-json/cases.json', import.meta.url);
mkdirSync(new URL('.', outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(book, null, 2)}\n`, 'utf8');

console.log('mock-json probe OK');
console.log('count=3 frozen exact (2026-12-15):');
console.log(expected3);
console.log('count=5 frozen exact matches hand-derived text; clamp cases:', cases.map((c) => `${c.name}=${c.expectedCount}`).join('; '));
