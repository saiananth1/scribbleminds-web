// Probe for the json-schema tool (JSON Schema Generator).
// Ports VERBATIM the json-schema branch in src/tools/suite/data-extras.ts
// (lines 221-242): JSON.parse in try/catch -> throw fixed error, recursive
// infer(), $schema spread, JSON.stringify(schema, null, 2), meta verbatim.
// The Blob download (schema.json) is not reproduced in Node; the filename
// is asserted as a constant taken from line 242.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const META = 'Inferred JSON Schema (draft 2020-12).'; // data-extras.ts:242
const DOWNLOAD_FILENAME = 'schema.json'; // data-extras.ts:242
const ERROR_TEXT = 'Enter valid JSON to infer a schema.'; // data-extras.ts:226

function generate(input) {
  let parsed;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error('Enter valid JSON to infer a schema.');
  }
  const infer = (value) => {
    if (Array.isArray(value)) {
      return { type: 'array', items: value.length ? infer(value[0]) : {}, minItems: value.length };
    }
    if (value && typeof value === 'object') {
      const properties = {};
      for (const [k, v] of Object.entries(value)) properties[k] = infer(v);
      return { type: 'object', properties, required: Object.keys(properties) };
    }
    if (value === null) return { type: 'null' };
    return { type: typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number') : typeof value };
  };
  const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', ...infer(parsed) };
  const text = JSON.stringify(schema, null, 2);
  return { meta: 'Inferred JSON Schema (draft 2020-12).', text, format: 'json', filename: DOWNLOAD_FILENAME };
}

const S = 'https://json-schema.org/draft/2020-12/schema';

const workedInput = [
  '{',
  '  "id": 7,',
  '  "name": "Ada",',
  '  "price": 9.5,',
  '  "active": true,',
  '  "note": null,',
  '  "tags": ["admin", "beta"]',
  '}',
].join('\n');

const workedOutput = [
  '{',
  `  "$schema": "${S}",`,
  '  "type": "object",',
  '  "properties": {',
  '    "id": {',
  '      "type": "integer"',
  '    },',
  '    "name": {',
  '      "type": "string"',
  '    },',
  '    "price": {',
  '      "type": "number"',
  '    },',
  '    "active": {',
  '      "type": "boolean"',
  '    },',
  '    "note": {',
  '      "type": "null"',
  '    },',
  '    "tags": {',
  '      "type": "array",',
  '      "items": {',
  '        "type": "string"',
  '      },',
  '      "minItems": 2',
  '    }',
  '  },',
  '  "required": [',
  '    "id",',
  '    "name",',
  '    "price",',
  '    "active",',
  '    "note",',
  '    "tags"',
  '  ]',
  '}',
].join('\n');

// Each `expected` below is the exact JSON.stringify(schema, null, 2) text the
// branch above prints (2-space indent, expanded objects/arrays). They are
// hand-derived from data-extras.ts:228-241 and asserted against the port.
const cases = [
  {
    name: 'flat object with mixed types',
    input: workedInput,
    expected: workedOutput,
  },
  {
    name: 'nested object recurses and requires keys at every level',
    input: '{"user":{"name":"Ada","address":{"city":"Paris","zip":"75001"}},"count":2}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "user": {',
      '      "type": "object",',
      '      "properties": {',
      '        "name": {',
      '          "type": "string"',
      '        },',
      '        "address": {',
      '          "type": "object",',
      '          "properties": {',
      '            "city": {',
      '              "type": "string"',
      '            },',
      '            "zip": {',
      '              "type": "string"',
      '            }',
      '          },',
      '          "required": [',
      '            "city",',
      '            "zip"',
      '          ]',
      '        }',
      '      },',
      '      "required": [',
      '        "name",',
      '        "address"',
      '      ]',
      '    },',
      '    "count": {',
      '      "type": "integer"',
      '    }',
      '  },',
      '  "required": [',
      '    "user",',
      '    "count"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'array of objects uses only the first element, later keys are invisible',
    input: '[{"id":1,"name":"Ada"},{"id":2,"extra":true,"score":9.5}]',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "array",',
      '  "items": {',
      '    "type": "object",',
      '    "properties": {',
      '      "id": {',
      '        "type": "integer"',
      '      },',
      '      "name": {',
      '        "type": "string"',
      '      }',
      '    },',
      '    "required": [',
      '      "id",',
      '      "name"',
      '    ]',
      '  },',
      '  "minItems": 2',
      '}',
    ].join('\n'),
  },
  {
    name: 'empty object gives empty properties and an empty required list',
    input: '{}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {},',
      '  "required": []',
      '}',
    ].join('\n'),
  },
  {
    name: 'empty array gives unconstrained items and minItems 0',
    input: '[]',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "array",',
      '  "items": {},',
      '  "minItems": 0',
      '}',
    ].join('\n'),
  },
  {
    name: 'empty containers nested inside an object keep that shape',
    input: '{"meta":{},"list":[]}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "meta": {',
      '      "type": "object",',
      '      "properties": {},',
      '      "required": []',
      '    },',
      '    "list": {',
      '      "type": "array",',
      '      "items": {},',
      '      "minItems": 0',
      '    }',
      '  },',
      '  "required": [',
      '    "meta",',
      '    "list"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'whole numbers are integer and fractional numbers are number, spelling is lost',
    input: '{"whole":42,"fraction":4.5,"exp":1e2,"trailing":2.0}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "whole": {',
      '      "type": "integer"',
      '    },',
      '    "fraction": {',
      '      "type": "number"',
      '    },',
      '    "exp": {',
      '      "type": "integer"',
      '    },',
      '    "trailing": {',
      '      "type": "integer"',
      '    }',
      '  },',
      '  "required": [',
      '    "whole",',
      '    "fraction",',
      '    "exp",',
      '    "trailing"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'null and false keep their own types',
    input: '{"note":null,"active":false}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "note": {',
      '      "type": "null"',
      '    },',
      '    "active": {',
      '      "type": "boolean"',
      '    }',
      '  },',
      '  "required": [',
      '    "note",',
      '    "active"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level array of scalars describes the first scalar and counts all items',
    input: '[1,2,3]',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "array",',
      '  "items": {',
      '    "type": "integer"',
      '  },',
      '  "minItems": 3',
      '}',
    ].join('\n'),
  },
  {
    name: 'mixed-type array still describes only the first element',
    input: '[1,"two",true]',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "array",',
      '  "items": {',
      '    "type": "integer"',
      '  },',
      '  "minItems": 3',
      '}',
    ].join('\n'),
  },
  {
    name: 'nested arrays recurse with the first-element rule at each level',
    input: '[[1,2],[3.5]]',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "array",',
      '  "items": {',
      '    "type": "array",',
      '    "items": {',
      '      "type": "integer"',
      '    },',
      '    "minItems": 2',
      '  },',
      '  "minItems": 2',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level string scalar',
    input: '"hi"',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "string"',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level integer scalar',
    input: '42',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "integer"',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level fractional scalar is number',
    input: '4.5',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "number"',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level null',
    input: 'null',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "null"',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level boolean',
    input: 'true',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "boolean"',
      '}',
    ].join('\n'),
  },
  {
    name: 'email and date looking strings stay plain strings with no format',
    input: '{"email":"ada@example.com","when":"2026-01-01"}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "email": {',
      '      "type": "string"',
      '    },',
      '    "when": {',
      '      "type": "string"',
      '    }',
      '  },',
      '  "required": [',
      '    "email",',
      '    "when"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'key order follows the sample and required follows the same order',
    input: '{"z":1,"a":2}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "z": {',
      '      "type": "integer"',
      '    },',
      '    "a": {',
      '      "type": "integer"',
      '    }',
      '  },',
      '  "required": [',
      '    "z",',
      '    "a"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'integer-like keys enumerate in numeric order before string keys',
    input: '{"10":"ten","2":"two","a":1}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "2": {',
      '      "type": "string"',
      '    },',
      '    "10": {',
      '      "type": "string"',
      '    },',
      '    "a": {',
      '      "type": "integer"',
      '    }',
      '  },',
      '  "required": [',
      '    "2",',
      '    "10",',
      '    "a"',
      '  ]',
      '}',
    ].join('\n'),
  },
  {
    name: 'duplicate keys in the JSON text keep only the last value from JSON.parse',
    input: '{"a":1,"a":"two"}',
    expected: [
      '{',
      `  "$schema": "${S}",`,
      '  "type": "object",',
      '  "properties": {',
      '    "a": {',
      '      "type": "string"',
      '    }',
      '  },',
      '  "required": [',
      '    "a"',
      '  ]',
      '}',
    ].join('\n'),
  },
];

const errorCases = [
  { name: 'empty input is refused with the fixed tool message', input: '', error: ERROR_TEXT },
  { name: 'a trailing comma is refused with the fixed tool message', input: '{"a":1,}', error: ERROR_TEXT },
  { name: 'plain text is refused with the fixed tool message', input: 'not json', error: ERROR_TEXT },
];

for (const entry of cases) {
  const out = generate(entry.input);
  assert.equal(out.meta, META, `${entry.name}: meta`);
  assert.equal(out.format, 'json', `${entry.name}: format`);
  assert.equal(out.filename, DOWNLOAD_FILENAME, `${entry.name}: filename`);
  assert.equal(out.text, entry.expected, `${entry.name}: schema text`);
  // No extra keywords are ever emitted by the branch.
  for (const banned of ['"$id"', '"title"', '"additionalProperties"', '"format"', '"enum"', '"minimum"', '"maximum"', '"pattern"', '"default"', '"description"']) {
    assert.ok(!out.text.includes(banned), `${entry.name}: must not contain ${banned}`);
  }
}

for (const entry of errorCases) {
  assert.throws(
    () => generate(entry.input),
    (err) => err instanceof Error && err.message === entry.error,
    entry.name,
  );
}

const fixture = {
  source: 'src/tools/suite/data-extras.ts json-schema branch (lines 221-242), replicated in .scratch/json-schema-probe/probe.mjs',
  meta: META,
  downloadFilename: DOWNLOAD_FILENAME,
  errorText: ERROR_TEXT,
  workedInput,
  workedOutput,
  cases: cases.map((entry) => ({ name: entry.name, live: true, input: entry.input, expected: entry.expected })),
  errorCases,
};

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/json-schema/cases.json', import.meta.url));
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`OK: ${cases.length} live cases + ${errorCases.length} error cases asserted; wrote ${outPath}`);
