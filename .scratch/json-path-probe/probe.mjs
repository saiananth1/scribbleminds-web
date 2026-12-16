// Probe for json-path.
//
// Equivalence: queryJsonPath() below replicates verbatim the json-path branch
// in src/tools/suite/data-suite.ts (lines 486-496):
//   const parsed = JSON.parse(input);
//   const expr = String(values.path || '$').trim().replace(/^\$\.?/, '');
//   const segments = expr.match(/[^.[\]]+/g) ?? [];
//   let cur: unknown = parsed;
//   for (const seg of segments) {
//     if (cur == null || typeof cur !== 'object') { cur = undefined; break; }
//     cur = (cur as Record<string, unknown>)[seg];
//   }
//   return { meta: `Path: $.${segments.join('.')}`, text: JSON.stringify(cur, null, 2) ?? 'undefined', format: 'json' };
// Consequences proven by the cases below: the leading "$" and its dot are
// optional (the replace strips "$" plus at most one dot, and nothing requires
// it); "." and "[" / "]" are the only delimiters, so steps are plain property
// lookups ("0" indexes an array, "*" / "?@.age" / "0:1" / "-1" are looked up
// literally and miss); quotes are never removed, so ['name'] looks up the
// literal string "'name'" and misses; ".." carries no recursion because the
// extra dot is just another delimiter; there is no validation of the path, so
// unbalanced brackets are tolerated and an empty path falls back to '$'.
// A miss is not an error: JSON.stringify(undefined) is undefined, so the
// output text is the literal fallback 'undefined'. Invalid JSON throws the
// JSON.parse SyntaxError uncaught (the workbench shows err.message verbatim).
// The registry entry (src/tools/suite/registry.ts lines 3195-3209) defines a
// textarea 'input' labelled 'JSON document', a text field 'path' labelled
// 'Path expression' with initial '$.users[0].name', and action 'Query JSON';
// processDataExtras has no json-path branch, so this branch is the only run.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees. Invalid-input
// messages are the engine's JSON.parse SyntaxError messages (no tool-specific
// prefix exists to quote); the browser test recomputes the expected message
// in-page instead of hard-coding an engine version.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

function queryJsonPath(input, path) {
  const parsed = JSON.parse(input);
  const expr = String(path || '$').trim().replace(/^\$\.?/, '');
  const segments = expr.match(/[^.[\]]+/g) ?? [];
  let cur = parsed;
  for (const seg of segments) {
    if (cur == null || typeof cur !== 'object') { cur = undefined; break; }
    cur = cur[seg];
  }
  return { meta: `Path: $.${segments.join('.')}`, text: JSON.stringify(cur, null, 2) ?? 'undefined' };
}

const workedInput = [
  '{',
  '  "users": [',
  '    {',
  '      "name": "Asha",',
  '      "age": 31,',
  '      "active": true,',
  '      "address": {',
  '        "city": "Pune",',
  '        "zip": "411001"',
  '      }',
  '    },',
  '    {',
  '      "name": "Rohan",',
  '      "age": 28,',
  '      "active": false,',
  '      "address": {',
  '        "city": "Goa",',
  '        "zip": "403001"',
  '      }',
  '    }',
  '  ],',
  '  "store": {',
  '    "name": "Corner Books",',
  '    "open": true',
  '  },',
  '  "catalog": {',
  '    "items": [',
  '      {',
  '        "sku": "BK-1"',
  '      },',
  '      {',
  '        "sku": "BK-2"',
  '      }',
  '    ]',
  '  },',
  '  "count": 2,',
  '  "note": null,',
  '  "first-name": "Ada",',
  '  "odd key": "spaced",',
  '  "a": {',
  '    "b": 7',
  '  },',
  '  "a.b": 99',
  '}',
].join('\n');

// The hand-written document must already be in canonical JSON.stringify form,
// because the root-path cases return the parsed value re-stringified.
assert.equal(JSON.stringify(JSON.parse(workedInput), null, 2), workedInput, 'workedInput is not canonical pretty JSON');

const workedPath = '$.users[0].name';
const workedOutput = '"Asha"';
const secondPath = '$.users[1].address';
const secondOutput = [
  '{',
  '  "city": "Goa",',
  '  "zip": "403001"',
  '}',
].join('\n');

const usersArray = [
  '[',
  '  {',
  '    "name": "Asha",',
  '    "age": 31,',
  '    "active": true,',
  '    "address": {',
  '      "city": "Pune",',
  '      "zip": "411001"',
  '    }',
  '  },',
  '  {',
  '    "name": "Rohan",',
  '    "age": 28,',
  '    "active": false,',
  '    "address": {',
  '      "city": "Goa",',
  '      "zip": "403001"',
  '    }',
  '  }',
  ']',
].join('\n');

const CASES = [
  { name: 'registry default path reads the first user name', path: '$.users[0].name', expected: '"Asha"', meta: 'Path: $.users.0.name' },
  { name: 'nested object keys chain with dots', path: '$.users[0].address.city', expected: '"Pune"', meta: 'Path: $.users.0.address.city' },
  { name: 'array index selects by zero-based position', path: '$.users[1].name', expected: '"Rohan"', meta: 'Path: $.users.1.name' },
  { name: 'index inside a nested array', path: '$.catalog.items[1].sku', expected: '"BK-2"', meta: 'Path: $.catalog.items.1.sku' },
  { name: 'object result is pretty-printed with a two-space indent', path: '$.users[1].address', expected: secondOutput, meta: 'Path: $.users.1.address' },
  { name: 'array result is pretty-printed whole', path: '$.users', expected: usersArray, meta: 'Path: $.users' },
  { name: 'number result is printed without quotes', path: '$.count', expected: '2', meta: 'Path: $.count' },
  { name: 'boolean result is printed as true', path: '$.store.open', expected: 'true', meta: 'Path: $.store.open' },
  { name: 'a present null is found and printed as null', path: '$.note', expected: 'null', meta: 'Path: $.note' },
  { name: 'index out of range prints the literal undefined', path: '$.users[9].name', expected: 'undefined', meta: 'Path: $.users.9.name' },
  { name: 'missing key prints the literal undefined', path: '$.users[0].email', expected: 'undefined', meta: 'Path: $.users.0.email' },
  { name: 'stepping past a scalar prints undefined', path: '$.users[0].name.first', expected: 'undefined', meta: 'Path: $.users.0.name.first' },
  { name: 'path without a leading dollar works the same', path: 'users[0].name', expected: '"Asha"', meta: 'Path: $.users.0.name' },
  { name: 'dollar without a following dot works the same', path: '$users[0].name', expected: '"Asha"', meta: 'Path: $.users.0.name' },
  { name: 'root dollar alone returns the whole document', path: '$', expected: workedInput, meta: 'Path: $.' },
  { name: 'empty path falls back to the whole document', path: '', expected: workedInput, meta: 'Path: $.' },
  { name: 'single-quoted bracket key is not unquoted and misses', path: "$['users'][0].name", expected: 'undefined', meta: "Path: $.'users'.0.name" },
  { name: 'double-quoted bracket key misses too', path: '$["users"][0].name', expected: 'undefined', meta: 'Path: $."users".0.name' },
  { name: 'key with a space is reached bare after the dot', path: '$.odd key', expected: '"spaced"', meta: 'Path: $.odd key' },
  { name: 'hyphenated key is reached after the dot', path: '$.first-name', expected: '"Ada"', meta: 'Path: $.first-name' },
  { name: 'bracket wildcard prints undefined', path: '$.users[*].name', expected: 'undefined', meta: 'Path: $.users.*.name' },
  { name: 'dot wildcard prints undefined', path: '$.store.*', expected: 'undefined', meta: 'Path: $.store.*' },
  { name: 'double dot at the root does not search deeper levels', path: '$..name', expected: 'undefined', meta: 'Path: $.name' },
  { name: 'double dot mid-path acts like a single dot', path: '$.users[0].address..city', expected: '"Pune"', meta: 'Path: $.users.0.address.city' },
  { name: 'negative index prints undefined', path: '$.users[-1].name', expected: 'undefined', meta: 'Path: $.users.-1.name' },
  { name: 'slice prints undefined', path: '$.catalog.items[0:1]', expected: 'undefined', meta: 'Path: $.catalog.items.0:1' },
  { name: 'filter prints undefined', path: '$.users[?@.age]', expected: 'undefined', meta: 'Path: $.users.?@.age' },
  { name: 'comma union prints undefined', path: '$.users[0,1].name', expected: 'undefined', meta: 'Path: $.users.0,1.name' },
  { name: 'dotted literal key reads as nested steps, not one key', path: '$.a.b', expected: '7', meta: 'Path: $.a.b' },
  { name: 'unbalanced brackets are tolerated, not rejected', path: '$.users[[0].name', expected: '"Asha"', meta: 'Path: $.users.0.name' },
  { name: 'length on an array is a plain property lookup', path: '$.users.length', expected: '2', meta: 'Path: $.users.length' },
];

const ERROR_CASES = [
  { name: 'empty JSON document is refused by JSON.parse', input: '', path: '$.users[0].name' },
  { name: 'a trailing comma is refused by JSON.parse', input: '{"users":[],}', path: '$.users[0].name' },
];

let failures = 0;
const fixtureCases = [];
for (const entry of CASES) {
  let got;
  try {
    got = queryJsonPath(workedInput, entry.path);
  } catch (err) {
    failures += 1;
    console.error(`FAIL ${entry.name}: threw ${err.message}`);
    continue;
  }
  if (got.text !== entry.expected || got.meta !== entry.meta) {
    failures += 1;
    console.error(`FAIL ${entry.name}:\n  got      text=${JSON.stringify(got.text)} meta=${JSON.stringify(got.meta)}\n  expected text=${JSON.stringify(entry.expected)} meta=${JSON.stringify(entry.meta)}`);
  } else {
    console.log(`ok ${entry.name} -> ${JSON.stringify(got.text)}`);
    fixtureCases.push({ name: entry.name, live: true, input: workedInput, path: entry.path, expected: got.text, meta: got.meta });
  }
}
for (const entry of ERROR_CASES) {
  try {
    queryJsonPath(entry.input, entry.path);
    failures += 1;
    console.error(`FAIL ${entry.name}: did not throw`);
  } catch (err) {
    entry.nodeError = err.message;
    console.log(`ok ${entry.name} -> throws ${JSON.stringify(err.message)} (Node; browser recomputes in-page)`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-path`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts json-path branch (lines 486-496), replicated in .scratch/json-path-probe/probe.mjs',
    workedInput,
    workedPath,
    workedOutput,
    secondPath,
    secondOutput,
    cases: fixtureCases,
    errorCases: ERROR_CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
