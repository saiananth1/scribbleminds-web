// Probe for the json-diff landing guide.
// Ports VERBATIM the json-diff branch of src/tools/suite/data-extras.ts
// (lines 245-275): both sides parsed in one try/catch that throws
// 'Both inputs must be valid JSON.' for either side (and for empty text),
// then a recursive walk that prunes subtrees whose JSON.stringify matches,
// recurses object-by-union-of-keys and array-by-index, and otherwise emits
// `${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`. Absent sides are
// `undefined` values, which interpolate as the literal word `undefined`.
// Writes tests/fixtures/examples/json-diff/cases.json.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function jsonDiff(values) {
  let left;
  let right;
  try {
    left = JSON.parse(String(values.left || ''));
    right = JSON.parse(String(values.right || ''));
  } catch {
    throw new Error('Both inputs must be valid JSON.');
  }
  const diffs = [];
  const walk = (a, b, path) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of keys) walk(a[k], b[k], `${path}.${k}`);
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const max = Math.max(a.length, b.length);
      for (let i = 0; i < max; i += 1) walk(a[i], b[i], `${path}[${i}]`);
      return;
    }
    diffs.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
  };
  walk(left, right, '$');
  return {
    meta: diffs.length ? `${diffs.length} difference(s) (key order ignored).` : 'Documents are equal (key order ignored).',
    text: diffs.join('\n') || 'No differences.',
    rows: [['Path', 'Change'], ...diffs.map((d) => { const [p, ...rest] = d.split(': '); return [p, rest.join(': ')]; })],
  };
}

const workedLeft = [
  '{',
  '  "name": "orders-api",',
  '  "replicas": 2,',
  '  "env": { "LOG_LEVEL": "info", "DEBUG": true },',
  '  "ports": [8080, 9090],',
  '  "owner": "platform",',
  '  "region": "eu-west-1"',
  '}',
].join('\n');

const workedRight = [
  '{',
  '  "region": "eu-west-1",',
  '  "ports": [8080, 9090, 9100],',
  '  "env": { "LOG_LEVEL": "warn" },',
  '  "replicas": 3,',
  '  "name": "orders-api",',
  '  "tls": true',
  '}',
].join('\n');

const workedOutput = [
  '$.replicas: 2 → 3',
  '$.env.LOG_LEVEL: "info" → "warn"',
  '$.env.DEBUG: true → undefined',
  '$.ports[2]: undefined → 9100',
  '$.owner: "platform" → undefined',
  '$.tls: undefined → true',
].join('\n');

const workedMeta = '6 difference(s) (key order ignored).';

const EQUAL_META = 'Documents are equal (key order ignored).';
const NO_DIFF = 'No differences.';
const HEADER = [['Path', 'Change']];

const cases = [
  {
    name: 'worked example: changed, nested, added and removed lines with reordered keys',
    live: true,
    left: workedLeft,
    right: workedRight,
    expectedText: workedOutput,
    expectedMeta: workedMeta,
    expectedRows: [
      ...HEADER,
      ['$.replicas', '2 → 3'],
      ['$.env.LOG_LEVEL', '"info" → "warn"'],
      ['$.env.DEBUG', 'true → undefined'],
      ['$.ports[2]', 'undefined → 9100'],
      ['$.owner', '"platform" → undefined'],
      ['$.tls', 'undefined → true'],
    ],
  },
  {
    name: 'reordered object keys are equal at every depth',
    live: true,
    left: '{"a":1,"b":{"c":2,"d":[1,2]}}',
    right: '{"b":{"d":[1,2],"c":2},"a":1}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'identical documents produce no differences',
    live: true,
    left: '{"a":1,"b":[true,null]}',
    right: '{"a":1,"b":[true,null]}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'changed scalar shows both values on one line',
    live: true,
    left: '{"name":"Ada","age":36}',
    right: '{"name":"Ada","age":37}',
    expectedText: '$.age: 36 → 37',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.age', '36 → 37']],
  },
  {
    name: 'added key shows undefined on the left side',
    live: true,
    left: '{"a":1}',
    right: '{"a":1,"b":"new"}',
    expectedText: '$.b: undefined → "new"',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.b', 'undefined → "new"']],
  },
  {
    name: 'removed key shows undefined on the right side',
    live: true,
    left: '{"a":1,"b":"new"}',
    right: '{"a":1}',
    expectedText: '$.b: "new" → undefined',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.b', '"new" → undefined']],
  },
  {
    name: 'nested change carries the full dotted path',
    live: true,
    left: '{"user":{"address":{"city":"London","zip":"E1"}}}',
    right: '{"user":{"address":{"city":"Cambridge","zip":"E1"}}}',
    expectedText: '$.user.address.city: "London" → "Cambridge"',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.user.address.city', '"London" → "Cambridge"']],
  },
  {
    name: 'array element change is reported at its bracket index',
    live: true,
    left: '{"tags":["a","b","c"]}',
    right: '{"tags":["a","x","c"]}',
    expectedText: '$.tags[1]: "b" → "x"',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.tags[1]', '"b" → "x"']],
  },
  {
    name: 'inserting at the front of an array shifts every index',
    live: true,
    left: '{"roles":["admin","dev"]}',
    right: '{"roles":["ops","admin","dev"]}',
    expectedText: [
      '$.roles[0]: "admin" → "ops"',
      '$.roles[1]: "dev" → "admin"',
      '$.roles[2]: undefined → "dev"',
    ].join('\n'),
    expectedMeta: '3 difference(s) (key order ignored).',
    expectedRows: [
      ...HEADER,
      ['$.roles[0]', '"admin" → "ops"'],
      ['$.roles[1]', '"dev" → "admin"'],
      ['$.roles[2]', 'undefined → "dev"'],
    ],
  },
  {
    name: 'removing the last array element shows undefined on the right',
    live: true,
    left: '[1,2,3]',
    right: '[1,2]',
    expectedText: '$[2]: 3 → undefined',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$[2]', '3 → undefined']],
  },
  {
    name: 'array order matters: swapping elements is a change at each index',
    live: true,
    left: '[1,2]',
    right: '[2,1]',
    expectedText: ['$[0]: 1 → 2', '$[1]: 2 → 1'].join('\n'),
    expectedMeta: '2 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$[0]', '1 → 2'], ['$[1]', '2 → 1']],
  },
  {
    name: 'type change from string to number is one changed line, not remove plus add',
    live: true,
    left: '{"seats":"5"}',
    right: '{"seats":5}',
    expectedText: '$.seats: "5" → 5',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.seats', '"5" → 5']],
  },
  {
    name: 'null present on the left and missing on the right is a change to undefined',
    live: true,
    left: '{"note":null,"keep":1}',
    right: '{"keep":1}',
    expectedText: '$.note: null → undefined',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.note', 'null → undefined']],
  },
  {
    name: 'missing on the left and null on the right is a change from undefined',
    live: true,
    left: '{"keep":1}',
    right: '{"keep":1,"note":null}',
    expectedText: '$.note: undefined → null',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.note', 'undefined → null']],
  },
  {
    name: 'null against null is equal, and empty objects are equal',
    live: true,
    left: '{"note":null,"empty":{}}',
    right: '{"empty":{},"note":null}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'numbers 1 and 1.0 parse to the same value and are equal',
    live: true,
    left: '{"n":1,"m":1.50}',
    right: '{"n":1.0,"m":1.5}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'empty documents are equal',
    live: true,
    left: '{}',
    right: '{}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'empty arrays are equal',
    live: true,
    left: '{"list":[]}',
    right: '{"list":[]}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'top-level scalars differ at the root path',
    live: true,
    left: '1',
    right: '2',
    expectedText: '$: 1 → 2',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$', '1 → 2']],
  },
  {
    name: 'object against array at the root is one whole-value line',
    live: true,
    left: '{"a":1}',
    right: '[1]',
    expectedText: '$: {"a":1} → [1]',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$', '{"a":1} → [1]']],
  },
  {
    name: 'object replaced by an empty array at a key is one line, not per-leaf lines',
    live: true,
    left: '{"a":{}}',
    right: '{"a":[]}',
    expectedText: '$.a: {} → []',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.a', '{} → []']],
  },
  {
    name: 'an added whole subtree is one line with the subtree as JSON text',
    live: true,
    left: '{"a":1}',
    right: '{"a":1,"meta":{"x":1,"y":2}}',
    expectedText: '$.meta: undefined → {"x":1,"y":2}',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.meta', 'undefined → {"x":1,"y":2}']],
  },
  {
    name: 'a removed whole subtree is one line with the subtree as JSON text',
    live: true,
    left: '{"a":1,"meta":{"x":1,"y":2}}',
    right: '{"a":1}',
    expectedText: '$.meta: {"x":1,"y":2} → undefined',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.meta', '{"x":1,"y":2} → undefined']],
  },
  {
    name: 'difference order follows left keys first, then right-only keys',
    live: true,
    left: '{"z":1,"a":2}',
    right: '{"a":20,"m":3,"z":10}',
    expectedText: ['$.z: 1 → 10', '$.a: 2 → 20', '$.m: undefined → 3'].join('\n'),
    expectedMeta: '3 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.z', '1 → 10'], ['$.a', '2 → 20'], ['$.m', 'undefined → 3']],
  },
  {
    name: 'integer-like keys enumerate in numeric order before other keys',
    live: true,
    left: '{"10":"a","2":"b","z":1}',
    right: '{"10":"A","2":"B","z":2}',
    expectedText: ['$.2: "b" → "B"', '$.10: "a" → "A"', '$.z: 1 → 2'].join('\n'),
    expectedMeta: '3 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.2', '"b" → "B"'], ['$.10', '"a" → "A"'], ['$.z', '1 → 2']],
  },
  {
    name: 'duplicate keys in the JSON text keep only the last value from JSON.parse',
    live: true,
    left: '{"a":1,"a":2}',
    right: '{"a":2}',
    expectedText: NO_DIFF,
    expectedMeta: EQUAL_META,
    expectedRows: [...HEADER],
  },
  {
    name: 'a key containing a dot is not escaped and reads like a nested path',
    live: true,
    left: '{"a.b":1}',
    right: '{"a":{"b":2}}',
    expectedText: ['$.a.b: 1 → undefined', '$.a: undefined → {"b":2}'].join('\n'),
    expectedMeta: '2 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.a.b', '1 → undefined'], ['$.a', 'undefined → {"b":2}']],
  },
  {
    name: 'a string value containing a colon-space survives the rows split rejoined',
    live: true,
    left: '{"note":"a: b"}',
    right: '{"note":"c"}',
    expectedText: '$.note: "a: b" → "c"',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.note', '"a: b" → "c"']],
  },
  {
    name: 'a key containing colon-space breaks the rows Path cell at the first colon-space',
    live: true,
    left: '{"a: b":1}',
    right: '{"a: b":2}',
    expectedText: '$.a: b: 1 → 2',
    expectedMeta: '1 difference(s) (key order ignored).',
    expectedRows: [...HEADER, ['$.a', 'b: 1 → 2']],
  },
];

const errorCases = [
  {
    name: 'invalid JSON on the left is refused with the one shared message',
    left: '{"a":1,}',
    right: '{"a":1}',
    expectedError: 'Both inputs must be valid JSON.',
  },
  {
    name: 'invalid JSON on the right is refused with the same message and no side named',
    left: '{"a":1}',
    right: '{"a":2,}',
    expectedError: 'Both inputs must be valid JSON.',
  },
  {
    name: 'an empty first text is refused',
    left: '',
    right: '{}',
    expectedError: 'Both inputs must be valid JSON.',
  },
  {
    name: 'an empty second text is refused',
    left: '{}',
    right: '',
    expectedError: 'Both inputs must be valid JSON.',
  },
  {
    name: 'both texts empty are refused',
    left: '',
    right: '',
    expectedError: 'Both inputs must be valid JSON.',
  },
  {
    name: 'plain text on both sides is refused',
    left: 'hello',
    right: 'world',
    expectedError: 'Both inputs must be valid JSON.',
  },
];

for (const entry of cases) {
  const out = jsonDiff({ left: entry.left, right: entry.right });
  assert.equal(out.text, entry.expectedText, `${entry.name} — text`);
  assert.equal(out.meta, entry.expectedMeta, `${entry.name} — meta`);
  assert.deepEqual(out.rows, entry.expectedRows, `${entry.name} — rows`);
}

for (const entry of errorCases) {
  assert.throws(
    () => jsonDiff({ left: entry.left, right: entry.right }),
    (err) => err instanceof Error && err.message === entry.expectedError,
    entry.name,
  );
}

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', '..', 'tests', 'fixtures', 'examples', 'json-diff', 'cases.json');
mkdirSync(dirname(outPath), { recursive: true });
const book = {
  source:
    'src/tools/suite/data-extras.ts json-diff branch (lines 245-275), replicated verbatim in .scratch/json-diff-probe/probe.mjs',
  workedLeft,
  workedRight,
  workedOutput,
  workedMeta,
  cases,
  errorCases,
};
writeFileSync(outPath, `${JSON.stringify(book, null, 2)}\n`);

console.log(`json-diff probe: ${cases.length} live cases and ${errorCases.length} error cases asserted, fixture written to ${outPath}`);
for (const entry of cases) {
  const out = jsonDiff({ left: entry.left, right: entry.right });
  console.log(`\n[${entry.name}]\nmeta: ${out.meta}\ntext:\n${out.text}`);
}
for (const entry of errorCases) {
  console.log(`\n[${entry.name}]\nerror: ${entry.expectedError}`);
}
