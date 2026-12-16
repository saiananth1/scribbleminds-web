// Probe for json-sort-keys.
//
// Equivalence: sortKeys() below replicates verbatim the json-sort-keys branch
// in src/tools/suite/data-suite.ts (sortJsonKeys helper lines 80-90 and the
// branch at lines 438-442):
//   function sortJsonKeys(value) {
//     if (Array.isArray(value)) return value.map(sortJsonKeys);
//     if (value && typeof value === 'object') {
//       const sorted = Object.create(null);
//       for (const key of Object.keys(value).sort()) {
//         sorted[key] = sortJsonKeys(value[key]);
//       }
//       return sorted;
//     }
//     return value;
//   }
//   const parsed = JSON.parse(input);
//   const out = JSON.stringify(sortJsonKeys(parsed), null, 2);
//   return { meta: `${out.length.toLocaleString()} chars`, text: out, format: 'json' };
// There is no try/catch around JSON.parse in this branch (unlike neighbouring
// branches), no comparator argument to .sort() (so JavaScript's default
// string sort applies: UTF-16 code-unit order, case-sensitive), and no
// special handling for integer-like keys. That matters: building a new
// object and inserting keys in sorted order does NOT produce alphabetical
// output for array-index keys ("1", "2", "10"), because JavaScript lists
// those keys first in ascending numeric order whatever order they were
// inserted in, and JSON.stringify follows that listing. The registry entry
// (src/tools/suite/registry.ts lines 3135-3146) defines one textarea field
// ('JSON object', action 'Sort Keys'); processDataExtras
// (src/tools/suite/data-extras.ts) has no json-sort-keys branch, so this
// branch is the only conversion that runs.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees.
// Invalid-input messages are the engine's JSON.parse SyntaxError messages
// (no tool-specific prefix exists to quote); the browser test recomputes the
// expected message in-page instead of hard-coding an engine version.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function sortJsonKeys(value) {
  if (Array.isArray(value)) return value.map(sortJsonKeys);
  if (value && typeof value === 'object') {
    const sorted = Object.create(null);
    for (const key of Object.keys(value).sort()) {
      sorted[key] = sortJsonKeys((value)[key]);
    }
    return sorted;
  }
  return value;
}

function sortKeys(input) {
  const parsed = JSON.parse(input);
  const out = JSON.stringify(sortJsonKeys(parsed), null, 2);
  return { meta: `${out.length.toLocaleString()} chars`, text: out };
}

const workedInput = [
  '{',
  '  "server": { "port": 8080, "host": "localhost" },',
  '  "name": "api",',
  '  "logging": { "level": "info", "enabled": true },',
  '  "features": [{ "id": 2, "name": "beta" }, { "enabled": false, "id": 1 }]',
  '}',
].join('\n');

const workedOutput = [
  '{',
  '  "features": [',
  '    {',
  '      "id": 2,',
  '      "name": "beta"',
  '    },',
  '    {',
  '      "enabled": false,',
  '      "id": 1',
  '    }',
  '  ],',
  '  "logging": {',
  '    "enabled": true,',
  '    "level": "info"',
  '  },',
  '  "name": "api",',
  '  "server": {',
  '    "host": "localhost",',
  '    "port": 8080',
  '  }',
  '}',
].join('\n');

const arraysInput = '{"tags": ["zebra", "apple"], "items": [{"z": 1, "a": 2}, {"b": 3, "a": 4}]}';

const arraysOutput = [
  '{',
  '  "items": [',
  '    {',
  '      "a": 2,',
  '      "z": 1',
  '    },',
  '    {',
  '      "a": 4,',
  '      "b": 3',
  '    }',
  '  ],',
  '  "tags": [',
  '    "zebra",',
  '    "apple"',
  '  ]',
  '}',
].join('\n');

const CASES = [
  {
    name: 'flat unsorted keys are reordered alphabetically',
    live: true,
    input: '{"z": 1, "a": 2, "m": 3}',
    expected: ['{', '  "a": 2,', '  "m": 3,', '  "z": 1', '}'].join('\n'),
  },
  {
    name: 'worked example: nested objects and objects inside arrays are sorted recursively',
    live: true,
    input: workedInput,
    expected: workedOutput,
  },
  {
    name: 'objects inside arrays are sorted but array element order is preserved',
    live: true,
    input: arraysInput,
    expected: arraysOutput,
  },
  {
    name: 'an array of scalars keeps its element order exactly',
    live: true,
    input: '{"nums": [3, 1, 2]}',
    expected: ['{', '  "nums": [', '    3,', '    1,', '    2', '  ]', '}'].join('\n'),
  },
  {
    name: 'mixed-case keys use default UTF-16 code-unit order: uppercase before lowercase',
    live: true,
    input: '{"b": 1, "A": 2, "a": 3, "B": 4, "Z": 5, "z": 6}',
    expected: [
      '{',
      '  "A": 2,',
      '  "B": 4,',
      '  "Z": 5,',
      '  "a": 3,',
      '  "b": 1,',
      '  "z": 6',
      '}',
    ].join('\n'),
  },
  {
    name: 'integer-like keys come first in numeric order, not alphabetical order',
    live: true,
    input: '{"b": 1, "10": "ten", "2": "two", "1": "one", "a": 2}',
    expected: [
      '{',
      '  "1": "one",',
      '  "2": "two",',
      '  "10": "ten",',
      '  "a": 2,',
      '  "b": 1',
      '}',
    ].join('\n'),
  },
  {
    name: 'unicode keys are ordered by UTF-16 code unit',
    live: true,
    input: '{"é": 1, "e": 2, "€": 3, "a": 4, "\u{1F600}": 5}',
    expected: [
      '{',
      '  "a": 4,',
      '  "e": 2,',
      '  "é": 1,',
      '  "€": 3,',
      '  "\u{1F600}": 5',
      '}',
    ].join('\n'),
  },
  {
    name: 'already-sorted input is printed again with a two-space indent',
    live: true,
    input: '{"a": 1, "b": 2, "c": 3}',
    expected: ['{', '  "a": 1,', '  "b": 2,', '  "c": 3', '}'].join('\n'),
  },
  {
    name: 'top-level array: objects inside are sorted, element order is preserved',
    live: true,
    input: '[{"z": 1, "a": 2}, 3, {"y": 1, "b": 2}]',
    expected: [
      '[',
      '  {',
      '    "a": 2,',
      '    "z": 1',
      '  },',
      '  3,',
      '  {',
      '    "b": 2,',
      '    "y": 1',
      '  }',
      ']',
    ].join('\n'),
  },
  {
    name: 'top-level number scalar passes through unchanged',
    live: true,
    input: '42',
    expected: '42',
  },
  {
    name: 'top-level string scalar passes through unchanged',
    live: true,
    input: '"hi"',
    expected: '"hi"',
  },
  {
    name: 'top-level null passes through unchanged',
    live: true,
    input: 'null',
    expected: 'null',
  },
  {
    name: 'top-level boolean passes through unchanged',
    live: true,
    input: 'true',
    expected: 'true',
  },
  {
    name: 'empty object stays an empty object',
    live: true,
    input: '{}',
    expected: '{}',
  },
  {
    name: 'empty array stays an empty array',
    live: true,
    input: '[]',
    expected: '[]',
  },
  {
    name: 'duplicate keys in the JSON text keep only the last value from JSON.parse',
    live: true,
    input: '{"a": 1, "b": 9, "a": 2}',
    expected: ['{', '  "a": 2,', '  "b": 9', '}'].join('\n'),
  },
  {
    name: 'leaf values keep their types and numbers are re-rendered by JSON.stringify',
    live: true,
    input: '{"b": 1e2, "a": 1.50, "s": "text", "n": null, "f": false}',
    expected: [
      '{',
      '  "a": 1.5,',
      '  "b": 100,',
      '  "f": false,',
      '  "n": null,',
      '  "s": "text"',
      '}',
    ].join('\n'),
  },
  {
    name: 'input whitespace and line breaks do not reach the output',
    live: true,
    input: '  {\n    "z" : { "b" : 1, "a" : 2 }\n  }\n',
    expected: ['{', '  "z": {', '    "a": 2,', '    "b": 1', '  }', '}'].join('\n'),
  },
];

const ERROR_CASES = [
  { name: 'empty input is refused by JSON.parse', input: '' },
  { name: 'a trailing comma is refused by JSON.parse', input: '{"a":1,}' },
  { name: 'plain non-JSON text is refused by JSON.parse', input: 'hello' },
];

let failures = 0;
for (const entry of CASES) {
  let got;
  try {
    got = sortKeys(entry.input).text;
  } catch (err) {
    failures += 1;
    console.error(`FAIL ${entry.name}: threw ${err.message}`);
    continue;
  }
  if (got !== entry.expected) {
    failures += 1;
    console.error(`FAIL ${entry.name}:\n  got      ${JSON.stringify(got)}\n  expected ${JSON.stringify(entry.expected)}`);
  } else {
    console.log(`ok ${entry.name} -> ${JSON.stringify(got)}`);
  }
}
// Meta line: the branch reports the output length verbatim as
// `${out.length.toLocaleString()} chars`. Assert the formula against the
// worked output so the guide's meta claim is probe-backed.
const workedMeta = sortKeys(workedInput).meta;
const expectedWorkedMeta = `${workedOutput.length.toLocaleString()} chars`;
if (workedMeta !== expectedWorkedMeta) {
  failures += 1;
  console.error(`FAIL meta line: got ${JSON.stringify(workedMeta)}, expected ${JSON.stringify(expectedWorkedMeta)}`);
} else {
  console.log(`ok meta line -> ${JSON.stringify(workedMeta)}`);
}
for (const entry of ERROR_CASES) {
  try {
    sortKeys(entry.input);
    failures += 1;
    console.error(`FAIL ${entry.name}: did not throw`);
  } catch (err) {
    entry.nodeError = err.message;
    console.log(`ok ${entry.name} -> throws ${JSON.stringify(err.message)} (Node; browser recomputes in-page)`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-sort-keys`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts sortJsonKeys (lines 80-90) and json-sort-keys branch (lines 438-442), replicated in .scratch/json-sort-keys-probe/probe.mjs',
    workedInput,
    workedOutput,
    cases: CASES,
    errorCases: ERROR_CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
