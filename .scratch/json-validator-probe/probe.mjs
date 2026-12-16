// Probe for json-validator.
//
// Equivalence: validate() below replicates verbatim the json-validator branch
// in src/tools/suite/data-extras.ts (lines 153-171), with `input` coerced the
// way line 98 does it (String(values.input || ''), no trim):
//   try { parsed = JSON.parse(input); kind = array/null/typeof;
//         return { meta: `Valid JSON (${kind}).`,
//                  text: JSON.stringify(parsed, null, 2), format: 'json' }; }
//   catch { message = err.message;
//           posMatch = /position\s+(\d+)/i.exec(message);
//           if (posMatch) { pos; before = input.slice(0, pos);
//             line = before.split('\n').length;
//             col = pos - before.lastIndexOf('\n');
//             where = `Error at line ${line}, column ${col} (offset ${pos}): …
//                      ${input.slice(max(0,pos-20), pos+20).replace(/\n/g,' ')}…`; }
//           return { meta: 'Invalid JSON.',
//                    text: [message, where].filter(Boolean).join('\n') }; }
// The registry entry (src/tools/suite/registry.ts line 3913) defines a single
// textarea field (id `input`, 9 rows, jelly label 'Input text', action
// 'JSON Validator') and no file-import field.
//
// Engine variance (the load-bearing caveat): line/column are derived ONLY
// when the engine's JSON.parse message matches /position\s+(\d+)/i. Current
// V8 (Node, Chromium) includes "at position N" for some errors but NOT for
// quoted-token errors ("Unexpected token ']', \"...\" is not valid JSON"),
// empty input, NaN/BOM/bad-keyword tokens — those produce no second line.
// Firefox phrases errors "at line N column M" with no word "position", and
// WebKit messages carry no position at all, so in those engines the tool
// shows the bare message only. Node messages are recorded in the fixture
// (nodeError / nodeText); the Playwright spec recomputes the expected text
// in-page from that browser's own JSON.parse message using this same
// algorithm instead of hard-coding Node strings.
// The BOM case is recorded with live:false: nothing strips U+FEFF before
// JSON.parse (Node throws), but a pasted BOM may not survive textarea fill
// identically in every browser, so it is documented here, not replayed live.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function validate(rawInput) {
  const input = String(rawInput || '');
  try {
    const parsed = JSON.parse(input);
    const kind = Array.isArray(parsed) ? 'array' : parsed === null ? 'null' : typeof parsed;
    return { meta: `Valid JSON (${kind}).`, text: JSON.stringify(parsed, null, 2), format: 'json' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const posMatch = /position\s+(\d+)/i.exec(message);
    let where = '';
    if (posMatch) {
      const pos = Number(posMatch[1]);
      const before = input.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      where = `Error at line ${line}, column ${col} (offset ${pos}): …${input.slice(Math.max(0, pos - 20), pos + 20).replace(/\n/g, ' ')}…`;
    }
    return { meta: 'Invalid JSON.', text: [message, where].filter(Boolean).join('\n') };
  }
}

function nodeError(input) {
  try {
    JSON.parse(input);
    return null;
  } catch (err) {
    return err.message;
  }
}

// Worked invalid example used in the guide: trailing comma on line 3 of the
// input; V8 reports the '}' on line 4 at offset 32, column 1.
const workedInput = ['{', '  "name": "Ada",', '  "age": 30,', '}'].join('\n');

const VALID_CASES = [
  {
    name: 'valid object is echoed re-formatted with two-space indent',
    live: true,
    input: '{"name":"Ada","age":30,"active":true}',
    expected: '{\n  "name": "Ada",\n  "age": 30,\n  "active": true\n}',
    meta: 'Valid JSON (object).',
  },
  {
    name: 'valid top-level array',
    live: true,
    input: '[1,"two",true,null]',
    expected: '[\n  1,\n  "two",\n  true,\n  null\n]',
    meta: 'Valid JSON (array).',
  },
  {
    name: 'valid top-level number scalar with surrounding whitespace',
    live: true,
    input: ' 42\n',
    expected: '42',
    meta: 'Valid JSON (number).',
  },
  {
    name: 'valid top-level string scalar',
    live: true,
    input: '"hi there"',
    expected: '"hi there"',
    meta: 'Valid JSON (string).',
  },
  {
    name: 'valid top-level boolean scalar',
    live: true,
    input: 'true',
    expected: 'true',
    meta: 'Valid JSON (boolean).',
  },
  {
    name: 'valid top-level null',
    live: true,
    input: 'null',
    expected: 'null',
    meta: 'Valid JSON (null).',
  },
  {
    name: 'deep nesting is valid and re-indented',
    live: true,
    input: '{"a":{"b":{"c":[1,{"d":true}]}}}',
    expected:
      '{\n  "a": {\n    "b": {\n      "c": [\n        1,\n        {\n          "d": true\n        }\n      ]\n    }\n  }\n}',
    meta: 'Valid JSON (object).',
  },
  {
    name: 'duplicate keys are valid syntax; the echo keeps the last value',
    live: true,
    input: '{"a":1,"b":9,"a":2}',
    expected: '{\n  "a": 2,\n  "b": 9\n}',
    meta: 'Valid JSON (object).',
  },
  {
    name: 'string escapes are normalized in the echo',
    live: true,
    input: '{"a":"\\u0041","b":"x\\/y"}',
    expected: '{\n  "a": "A",\n  "b": "x/y"\n}',
    meta: 'Valid JSON (object).',
  },
  {
    name: 'numbers are re-rendered in the echo, not copied verbatim',
    live: true,
    input: '{"exp":1e2,"dec":1.50}',
    expected: '{\n  "exp": 100,\n  "dec": 1.5\n}',
    meta: 'Valid JSON (object).',
  },
];

const INVALID_CASES = [
  {
    name: 'worked example: trailing comma, error reported at the } on line 4',
    live: true,
    input: workedInput,
    nodeError:
      'Expected double-quoted property name in JSON at position 32 (line 4 column 1)',
    nodeText:
      'Expected double-quoted property name in JSON at position 32 (line 4 column 1)\nError at line 4, column 1 (offset 32): …"Ada",   "age": 30, }…',
  },
  {
    name: 'trailing comma after line 2 property, error at } on line 3 column 1',
    live: true,
    input: '{\n  "a": 1,\n}',
    nodeError:
      'Expected double-quoted property name in JSON at position 12 (line 3 column 1)',
    nodeText:
      'Expected double-quoted property name in JSON at position 12 (line 3 column 1)\nError at line 3, column 1 (offset 12): …{   "a": 1, }…',
  },
  {
    name: 'unclosed brace, error at end of input on line 1 column 8',
    live: true,
    input: '{"a": 1',
    nodeError: "Expected ',' or '}' after property value in JSON at position 7 (line 1 column 8)",
    nodeText:
      "Expected ',' or '}' after property value in JSON at position 7 (line 1 column 8)\nError at line 1, column 8 (offset 7): …{\"a\": 1…",
  },
  {
    name: 'bad token mid-line (tru): V8 message has no position, so no line/column line',
    live: true,
    input: '{"a": tru}',
    nodeError: 'Unexpected token \'}\', "{"a": tru}" is not valid JSON',
    nodeText: 'Unexpected token \'}\', "{"a": tru}" is not valid JSON',
  },
  {
    name: 'single-quoted key on line 1 column 2',
    live: true,
    input: "{'a': 1}",
    nodeError: "Expected property name or '}' in JSON at position 1 (line 1 column 2)",
    nodeText:
      "Expected property name or '}' in JSON at position 1 (line 1 column 2)\nError at line 1, column 2 (offset 1): …{'a': 1}…",
  },
  {
    name: 'missing comma between properties, error at next key line 3 column 3',
    live: true,
    input: '{\n  "a": 1\n  "b": 2\n}',
    nodeError:
      "Expected ',' or '}' after property value in JSON at position 13 (line 3 column 3)",
    nodeText:
      "Expected ',' or '}' after property value in JSON at position 13 (line 3 column 3)\nError at line 3, column 3 (offset 13): …{   \"a\": 1   \"b\": 2 }…",
  },
  {
    name: 'trailing content after a complete value, line 1 column 4',
    live: true,
    input: '{} {}',
    nodeError:
      'Unexpected non-whitespace character after JSON at position 3 (line 1 column 4)',
    nodeText:
      'Unexpected non-whitespace character after JSON at position 3 (line 1 column 4)\nError at line 1, column 4 (offset 3): …{} {}…',
  },
  {
    name: 'empty input: invalid, V8 message has no position',
    live: true,
    input: '',
    nodeError: 'Unexpected end of JSON input',
    nodeText: 'Unexpected end of JSON input',
  },
  {
    name: 'whitespace-only input: invalid like empty, V8 message has no position',
    live: true,
    input: '  \n\t ',
    nodeError: 'Unexpected end of JSON input',
    nodeText: 'Unexpected end of JSON input',
  },
  {
    name: 'NaN token: invalid, V8 quoted-token message has no position',
    live: true,
    input: '{"a": NaN}',
    nodeError: 'Unexpected token \'N\', "{"a": NaN}" is not valid JSON',
    nodeText: 'Unexpected token \'N\', "{"a": NaN}" is not valid JSON',
  },
  {
    name: 'Infinity token: invalid, V8 quoted-token message has no position',
    live: true,
    input: '{"a": Infinity}',
    nodeError: 'Unexpected token \'I\', "{"a": Infinity}" is not valid JSON',
    nodeText: 'Unexpected token \'I\', "{"a": Infinity}" is not valid JSON',
  },
  {
    name: 'comment inside an object: invalid, position on line 1 column 9',
    live: true,
    input: '{"a": 1 /* hi */}',
    nodeError: "Expected ',' or '}' after property value in JSON at position 8 (line 1 column 9)",
    nodeText:
      "Expected ',' or '}' after property value in JSON at position 8 (line 1 column 9)\nError at line 1, column 9 (offset 8): …{\"a\": 1 /* hi */}…",
  },
  {
    name: 'BOM-prefixed JSON: invalid, nothing strips U+FEFF before JSON.parse',
    live: false,
    input: '\uFEFF{"a":1}',
    nodeError: 'Unexpected token \'﻿\', "﻿{"a":1}" is not valid JSON',
    nodeText: 'Unexpected token \'﻿\', "﻿{"a":1}" is not valid JSON',
  },
];

let failures = 0;
for (const entry of VALID_CASES) {
  const got = validate(entry.input);
  if (got.text !== entry.expected || got.meta !== entry.meta) {
    failures += 1;
    console.error(
      `FAIL ${entry.name}:\n  got      text ${JSON.stringify(got.text)} meta ${JSON.stringify(got.meta)}\n  expected text ${JSON.stringify(entry.expected)} meta ${JSON.stringify(entry.meta)}`,
    );
  } else {
    console.log(`ok valid ${entry.name} -> meta ${JSON.stringify(got.meta)} text ${JSON.stringify(got.text)}`);
  }
}
for (const entry of INVALID_CASES) {
  const got = validate(entry.input);
  const raw = nodeError(entry.input);
  entry.meta = got.meta;
  entry.nodeErrorActual = raw;
  if (got.meta !== 'Invalid JSON.' || got.text !== entry.nodeText || raw !== entry.nodeError) {
    failures += 1;
    console.error(
      `FAIL ${entry.name}:\n  got      meta ${JSON.stringify(got.meta)} text ${JSON.stringify(got.text)} raw ${JSON.stringify(raw)}\n  expected meta "Invalid JSON." text ${JSON.stringify(entry.nodeText)} raw ${JSON.stringify(entry.nodeError)}`,
    );
  } else {
    const hasWhere = got.text.includes('\nError at line ');
    console.log(
      `ok invalid ${entry.name} -> ${JSON.stringify(got.text)}${hasWhere ? '' : ' (no line/column line: engine message carries no position)'}`,
    );
  }
  delete entry.nodeErrorActual;
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const worked = INVALID_CASES[0];
const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-validator`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source:
      'src/tools/suite/data-extras.ts json-validator branch (lines 153-171, input coercion line 98), replicated in .scratch/json-validator-probe/probe.mjs',
    nodeVersion: process.version,
    workedInput,
    workedNodeError: worked.nodeError,
    workedNodeText: worked.nodeText,
    validCases: VALID_CASES,
    invalidCases: INVALID_CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
console.log(`worked invalid example (Node ${process.version}): ${JSON.stringify(worked.nodeText)}`);
