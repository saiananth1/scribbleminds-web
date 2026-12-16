// Probe for the json-to-typescript tool (JSON to TypeScript).
// Ports VERBATIM jsonToTs (src/tools/suite/data-suite.ts lines 92-122) and
// the json-to-typescript branch (lines 353-368): JSON.parse in try/catch ->
// throw `Invalid JSON: ${err.message}`, rootName = String(values.rootName
// || 'Root').trim() || 'Root', meta and `${rootName.toLowerCase()}.d.ts`
// download filename. The Blob download is not reproduced in Node; the
// filename is asserted as a constant derived from line 366.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function jsonToTs(value, rootName = 'Root') {
  const defs = [];
  const seen = new Set();

  function inferType(val, name) {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (!val.length) return 'unknown[]';
      const elemTypes = [...new Set(val.map((item) => inferType(item, `${name}Item`)))];
      return elemTypes.length === 1 ? `${elemTypes[0]}[]` : `(${elemTypes.join(' | ')})[]`;
    }
    if (typeof val === 'object') {
      const safeName = name.replace(/[^a-zA-Z0-9_]/g, '') || 'Item';
      if (!seen.has(safeName)) {
        seen.add(safeName);
        const lines = Object.entries(val).map(([k, v]) => {
          const prop = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
          const childName = k.charAt(0).toUpperCase() + k.slice(1);
          return `  ${prop}: ${inferType(v, childName)};`;
        });
        defs.push(`export interface ${safeName} {\n${lines.join('\n')}\n}`);
      }
      return safeName;
    }
    return typeof val;
  }

  const top = inferType(value, rootName);
  if (!defs.length) return `export type ${rootName} = ${top};`;
  return defs.reverse().join('\n\n');
}

function generate(input, rootNameValue) {
  let parsed;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    throw new Error(`Invalid JSON: ${err.message}`);
  }
  const rootName = String(rootNameValue || 'Root').trim() || 'Root';
  const ts = jsonToTs(parsed, rootName);
  return {
    meta: `Generated TypeScript definitions for ${rootName}.`,
    text: ts,
    format: 'code',
    filename: `${rootName.toLowerCase()}.d.ts`,
  };
}

const workedInput = [
  '{',
  '  "id": 7,',
  '  "name": "Ada",',
  '  "active": true,',
  '  "note": null,',
  '  "address": {',
  '    "city": "Paris",',
  '    "zip": "75001"',
  '  },',
  '  "tags": ["admin", "beta"]',
  '}',
].join('\n');

const workedOutput = [
  'export interface Root {',
  '  id: number;',
  '  name: string;',
  '  active: boolean;',
  '  note: null;',
  '  address: Address;',
  '  tags: string[];',
  '}',
  '',
  'export interface Address {',
  '  city: string;',
  '  zip: string;',
  '}',
].join('\n');

const secondInput =
  '{"id":7,"lines":[{"sku":"MUG-01","qty":2},{"sku":"TEE-L","qty":1,"giftWrap":true}]}';

const secondOutput = [
  'export interface Root {',
  '  id: number;',
  '  lines: LinesItem[];',
  '}',
  '',
  'export interface LinesItem {',
  '  sku: string;',
  '  qty: number;',
  '}',
].join('\n');

// Every `expected` below is hand-derived from data-suite.ts:92-122 and
// asserted against the verbatim port above.
const cases = [
  {
    name: 'flat and nested object becomes named interfaces, root first',
    input: workedInput,
    rootName: 'Root',
    expected: workedOutput,
  },
  {
    name: 'nested naming uppercases only the first character and keeps underscores, output is reversed discovery order',
    input: '{"id":7,"billing_address":{"city":"Paris"},"owner":{"name":"Ada","address":{"city":"Lyon"}}}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  id: number;',
      '  billing_address: Billing_address;',
      '  owner: Owner;',
      '}',
      '',
      'export interface Owner {',
      '  name: string;',
      '  address: Address;',
      '}',
      '',
      'export interface Address {',
      '  city: string;',
      '}',
      '',
      'export interface Billing_address {',
      '  city: string;',
      '}',
    ].join('\n'),
  },
  {
    name: 'array of objects with differing keys keeps only the first element shape, no optional markers',
    input: secondInput,
    rootName: 'Root',
    expected: secondOutput,
  },
  {
    name: 'whole and fractional numbers both become number with no integer distinction',
    input: '{"whole":42,"fraction":4.5,"exp":100}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  whole: number;',
      '  fraction: number;',
      '  exp: number;',
      '}',
    ].join('\n'),
  },
  {
    name: 'primitive arrays use the element type and mixed arrays use a parenthesised union',
    input: '{"scores":[1,2,3],"values":[1,"two",true,null],"tags":["admin","beta"]}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  scores: number[];',
      '  values: (number | string | boolean | null)[];',
      '  tags: string[];',
      '}',
    ].join('\n'),
  },
  {
    name: 'standalone null stays null while null beside a value joins the union',
    input: '{"a":null,"b":[1,null]}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  a: null;',
      '  b: (number | null)[];',
      '}',
    ].join('\n'),
  },
  {
    name: 'empty object nested inside a value becomes an empty interface and empty array becomes unknown array',
    input: '{"meta":{},"list":[]}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  meta: Meta;',
      '  list: unknown[];',
      '}',
      '',
      'export interface Meta {',
      '',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level empty object becomes an empty interface with a blank line',
    input: '{}',
    rootName: 'Root',
    expected: ['export interface Root {', '', '}'].join('\n'),
  },
  {
    name: 'top-level empty array becomes a type alias to unknown array',
    input: '[]',
    rootName: 'Root',
    expected: 'export type Root = unknown[];',
  },
  {
    name: 'top-level array of objects emits only the RootItem interface from the first element and no Root alias',
    input: '[{"id":1,"name":"Ada"},{"id":2,"extra":true}]',
    rootName: 'Root',
    expected: [
      'export interface RootItem {',
      '  id: number;',
      '  name: string;',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level primitive array becomes a type alias',
    input: '[1,2,3]',
    rootName: 'Root',
    expected: 'export type Root = number[];',
  },
  {
    name: 'nested arrays repeat the array rule at each level',
    input: '{"matrix":[[1,2],[3]],"pairs":[[1,"two"]]}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  matrix: number[][];',
      '  pairs: (number | string)[][];',
      '}',
    ].join('\n'),
  },
  {
    name: 'top-level string scalar becomes a type alias',
    input: '"hello"',
    rootName: 'Root',
    expected: 'export type Root = string;',
  },
  {
    name: 'top-level number scalar becomes a type alias',
    input: '42',
    rootName: 'Root',
    expected: 'export type Root = number;',
  },
  {
    name: 'top-level boolean scalar becomes a type alias',
    input: 'true',
    rootName: 'Root',
    expected: 'export type Root = boolean;',
  },
  {
    name: 'top-level null becomes a type alias to null',
    input: 'null',
    rootName: 'Root',
    expected: 'export type Root = null;',
  },
  {
    name: 'weird keys are quoted when not valid identifiers and left bare when they are',
    input: '{"first-name":"Ada","123abc":1,"my key":true,"$ok":2,"_under":3}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  "first-name": string;',
      '  "123abc": number;',
      '  "my key": boolean;',
      '  $ok: number;',
      '  _under: number;',
      '}',
    ].join('\n'),
  },
  {
    name: 'weird keys holding objects strip punctuation from the interface name without capitalising the next word',
    input: '{"first-name":{"v":"Ada"},"my key":{"v":1}}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  "first-name": Firstname;',
      '  "my key": Mykey;',
      '}',
      '',
      'export interface Mykey {',
      '  v: number;',
      '}',
      '',
      'export interface Firstname {',
      '  v: string;',
      '}',
    ].join('\n'),
  },
  {
    name: 'digit-start key holding an object produces a digit-start interface name verbatim',
    input: '{"123abc":{"v":1}}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  "123abc": 123abc;',
      '}',
      '',
      'export interface 123abc {',
      '  v: number;',
      '}',
    ].join('\n'),
  },
  {
    name: 'two keys that capitalise to the same interface name keep only the first shape',
    input: '{"address":{"city":"Paris"},"Address":{"zip":"75001"}}',
    rootName: 'Root',
    expected: [
      'export interface Root {',
      '  address: Address;',
      '  Address: Address;',
      '}',
      '',
      'export interface Address {',
      '  city: string;',
      '}',
    ].join('\n'),
  },
  {
    name: 'custom root name names the root interface',
    input: '{"id":7,"name":"Ada"}',
    rootName: 'UserProfile',
    expected: [
      'export interface UserProfile {',
      '  id: number;',
      '  name: string;',
      '}',
    ].join('\n'),
  },
  {
    name: 'root name with a space is stripped for an object interface but keeps its lowercase',
    input: '{"id":7}',
    rootName: 'my root',
    expected: ['export interface myroot {', '  id: number;', '}'].join('\n'),
  },
  {
    name: 'root name with a space is kept verbatim in a scalar type alias',
    input: '"hello"',
    rootName: 'my root',
    expected: 'export type my root = string;',
  },
];

const errorCases = [
  { name: 'a trailing comma is refused with the Invalid JSON prefix and the parser message', input: '{"a":1,}' },
  { name: 'empty input is refused with the Invalid JSON prefix and the parser message', input: '' },
  { name: 'plain text is refused with the Invalid JSON prefix and the parser message', input: 'not json' },
];

const ERROR_PREFIX = 'Invalid JSON: '; // data-suite.ts:358

for (const entry of cases) {
  const rootName = String(entry.rootName || 'Root').trim() || 'Root';
  const meta = `Generated TypeScript definitions for ${rootName}.`; // data-suite.ts:363
  const filename = `${rootName.toLowerCase()}.d.ts`; // data-suite.ts:366
  const out = generate(entry.input, entry.rootName);
  assert.equal(out.meta, meta, `${entry.name}: meta`);
  assert.equal(out.format, 'code', `${entry.name}: format`);
  assert.equal(out.filename, filename, `${entry.name}: filename`);
  assert.equal(out.text, entry.expected, `${entry.name}: TypeScript text`);
  // No optional markers and no any are ever emitted by this branch.
  assert.ok(!out.text.includes('?:'), `${entry.name}: must not contain optional markers`);
  assert.ok(!/\bany\b/.test(out.text), `${entry.name}: must not contain any`);
}

for (const entry of errorCases) {
  let parserMessage;
  try {
    JSON.parse(entry.input);
  } catch (err) {
    parserMessage = err.message;
  }
  assert.ok(parserMessage, `${entry.name}: parser must fail`);
  assert.throws(
    () => generate(entry.input, 'Root'),
    (err) => err instanceof Error && err.message === `${ERROR_PREFIX}${parserMessage}`,
    entry.name,
  );
}

const fixture = {
  source:
    'src/tools/suite/data-suite.ts json-to-typescript branch (lines 353-368) and jsonToTs (lines 92-122), replicated in .scratch/json-to-typescript-probe/probe.mjs',
  errorPrefix: ERROR_PREFIX,
  workedInput,
  workedOutput,
  secondInput,
  secondOutput,
  cases: cases.map((entry) => {
    const rootName = String(entry.rootName || 'Root').trim() || 'Root';
    return {
      name: entry.name,
      live: true,
      input: entry.input,
      rootName,
      expected: entry.expected,
      meta: `Generated TypeScript definitions for ${rootName}.`,
      downloadFilename: `${rootName.toLowerCase()}.d.ts`,
    };
  }),
  errorCases,
};

const outPath = fileURLToPath(
  new URL('../../tests/fixtures/examples/json-to-typescript/cases.json', import.meta.url),
);
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`OK: ${cases.length} live cases + ${errorCases.length} error cases asserted; wrote ${outPath}`);
for (const entry of cases) {
  console.log(`--- ${entry.name} ---`);
  console.log(generate(entry.input, entry.rootName).text);
}
