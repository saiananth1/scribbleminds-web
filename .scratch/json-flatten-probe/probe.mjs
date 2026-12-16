// Probe for json-flatten.
//
// Equivalence: flatten() below replicates verbatim the json-flatten branch in
// src/tools/suite/data-suite.ts (lines 444-458):
//   const parsed = JSON.parse(input);
//   const flat: Record<string, unknown> = {};
//   const walk = (obj: unknown, prefix: string) => {
//     if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
//       for (const [k, v] of Object.entries(obj)) walk(v, prefix ? `${prefix}.${k}` : k);
//     } else if (Array.isArray(obj)) {
//       obj.forEach((v, idx) => walk(v, `${prefix}[${idx}]`));
//     } else {
//       flat[prefix] = obj;
//     }
//   };
//   walk(parsed, '');
//   return { text: JSON.stringify(flat, null, 2), format: 'json' };
// There is no try/catch around JSON.parse in this branch (unlike neighbouring
// branches), no key escaping, no empty-container guard, and no sorting:
// Object.entries order is walked depth-first and later assignments to the
// same flat key overwrite earlier ones. The registry entry
// (src/tools/suite/registry.ts lines 3147-3158) defines one textarea field
// ('Nested JSON', action 'Flatten JSON') and no file-import field;
// processDataExtras (src/tools/suite/data-extras.ts) has no json-flatten
// branch, so this branch is the only conversion that runs.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees.
// Invalid-input messages are the engine's JSON.parse SyntaxError messages
// (no tool-specific prefix exists to quote); the browser test recomputes the
// expected message in-page instead of hard-coding an engine version.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function flatten(input) {
  const parsed = JSON.parse(input);
  const flat = {};
  const walk = (obj, prefix) => {
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) walk(v, prefix ? `${prefix}.${k}` : k);
    } else if (Array.isArray(obj)) {
      obj.forEach((v, idx) => walk(v, `${prefix}[${idx}]`));
    } else {
      flat[prefix] = obj;
    }
  };
  walk(parsed, '');
  return JSON.stringify(flat, null, 2);
}

const workedInput = [
  '{',
  '  "app": {',
  '    "name": "Scribbleminds",',
  '    "flags": { "offline": true }',
  '  },',
  '  "catalog": {',
  '    "tools": 612,',
  '    "site": { "enabled": false }',
  '  },',
  '  "note": null',
  '}',
].join('\n');

const workedOutput = [
  '{',
  '  "app.name": "Scribbleminds",',
  '  "app.flags.offline": true,',
  '  "catalog.tools": 612,',
  '  "catalog.site.enabled": false,',
  '  "note": null',
  '}',
].join('\n');

const CASES = [
  {
    name: 'nested objects become dot paths, leaves keep their types',
    live: true,
    input: workedInput,
    expected: workedOutput,
  },
  {
    name: 'arrays use bracket indexes, including arrays of objects and nested arrays',
    live: true,
    input: '{"tags": ["admin", "beta"], "items": [{"sku": "A-1", "qty": 2}, {"sku": "B-2", "qty": 1, "price": 9.5}], "matrix": [[1, 2], [3]]}',
    expected: [
      '{',
      '  "tags[0]": "admin",',
      '  "tags[1]": "beta",',
      '  "items[0].sku": "A-1",',
      '  "items[0].qty": 2,',
      '  "items[1].sku": "B-2",',
      '  "items[1].qty": 1,',
      '  "items[1].price": 9.5,',
      '  "matrix[0][0]": 1,',
      '  "matrix[0][1]": 2,',
      '  "matrix[1][0]": 3',
      '}',
    ].join('\n'),
  },
  {
    name: 'empty objects and arrays nested inside leave no key',
    live: true,
    input: '{"keep":1,"meta":{},"list":[],"nested":{"inner":{},"arr":[[]]},"after":2}',
    expected: ['{', '  "keep": 1,', '  "after": 2', '}'].join('\n'),
  },
  {
    name: 'top-level empty object flattens to an empty object',
    live: true,
    input: '{}',
    expected: '{}',
  },
  {
    name: 'top-level empty array flattens to an empty object',
    live: true,
    input: '[]',
    expected: '{}',
  },
  {
    name: 'an object whose only value is empty flattens to an empty object',
    live: true,
    input: '{"a":{}}',
    expected: '{}',
  },
  {
    name: 'dotted keys are not escaped and collide with nested paths',
    live: true,
    input: '{"a.b":1,"a":{"b":2},"c.d.e":3}',
    expected: ['{', '  "a.b": 2,', '  "c.d.e": 3', '}'].join('\n'),
  },
  {
    name: 'bracket-looking literal keys are not escaped',
    live: true,
    input: '{"x[0]":2,"plain":true}',
    expected: ['{', '  "x[0]": 2,', '  "plain": true', '}'].join('\n'),
  },
  {
    name: 'a bracket-looking literal key collides with a real array index',
    live: true,
    input: '{"tags[0]":"literal","tags":["x"]}',
    expected: ['{', '  "tags[0]": "x"', '}'].join('\n'),
  },
  {
    name: 'top-level array of objects starts keys with a bracket index',
    live: true,
    input: '[{"id":1},{"id":2}]',
    expected: ['{', '  "[0].id": 1,', '  "[1].id": 2', '}'].join('\n'),
  },
  {
    name: 'top-level array of scalars starts keys with a bracket index',
    live: true,
    input: '[1,2]',
    expected: ['{', '  "[0]": 1,', '  "[1]": 2', '}'].join('\n'),
  },
  {
    name: 'top-level number is stored under the empty key',
    live: true,
    input: '42',
    expected: ['{', '  "": 42', '}'].join('\n'),
  },
  {
    name: 'top-level string is stored under the empty key',
    live: true,
    input: '"hi"',
    expected: ['{', '  "": "hi"', '}'].join('\n'),
  },
  {
    name: 'top-level null is stored under the empty key',
    live: true,
    input: 'null',
    expected: ['{', '  "": null', '}'].join('\n'),
  },
  {
    name: 'top-level boolean is stored under the empty key',
    live: true,
    input: 'true',
    expected: ['{', '  "": true', '}'].join('\n'),
  },
  {
    name: 'key order is depth-first traversal order, not sorted',
    live: true,
    input: '{"z":{"y":1,"x":2},"a":3}',
    expected: ['{', '  "z.y": 1,', '  "z.x": 2,', '  "a": 3', '}'].join('\n'),
  },
  {
    name: 'integer-like object keys enumerate in numeric order and join with a dot',
    live: true,
    input: '{"101":{"name":"Ada"},"2":"two","10":"ten"}',
    expected: ['{', '  "2": "two",', '  "10": "ten",', '  "101.name": "Ada"', '}'].join('\n'),
  },
  {
    name: 'leaf values keep JSON types and numbers are re-rendered by JSON.stringify',
    live: true,
    input: '{"s":"text","exp":1e2,"dec":1.50,"neg":-3,"b":false,"z":null,"empty":""}',
    expected: [
      '{',
      '  "s": "text",',
      '  "exp": 100,',
      '  "dec": 1.5,',
      '  "neg": -3,',
      '  "b": false,',
      '  "z": null,',
      '  "empty": ""',
      '}',
    ].join('\n'),
  },
  {
    name: 'duplicate keys in the JSON text keep the last value from JSON.parse',
    live: true,
    input: '{"a":1,"a":2}',
    expected: ['{', '  "a": 2', '}'].join('\n'),
  },
  {
    name: 'input whitespace and line breaks do not reach the output',
    live: true,
    input: '  {\n    "a" : { "b" : 1 }\n  }\n',
    expected: ['{', '  "a.b": 1', '}'].join('\n'),
  },
];

const ERROR_CASES = [
  { name: 'empty input is refused by JSON.parse', input: '' },
  { name: 'a trailing comma is refused by JSON.parse', input: '{"a":1,}' },
];

let failures = 0;
for (const entry of CASES) {
  let got;
  try {
    got = flatten(entry.input);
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
for (const entry of ERROR_CASES) {
  try {
    flatten(entry.input);
    failures += 1;
    console.error(`FAIL ${entry.name}: did not throw`);
  } catch (err) {
    entry.nodeError = err.message;
    console.log(`ok ${entry.name} -> throws ${JSON.stringify(err.message)} (Node; browser recomputes in-page)`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-flatten`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source: 'src/tools/suite/data-suite.ts json-flatten branch (lines 444-458), replicated in .scratch/json-flatten-probe/probe.mjs',
    workedInput,
    workedOutput,
    cases: CASES,
    errorCases: ERROR_CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
