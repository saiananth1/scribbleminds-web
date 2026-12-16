// Probe for json-minifier.
//
// Equivalence: minify() below replicates verbatim the json-minifier branch in
// src/tools/suite/data-suite.ts (lines 438-442):
//   const parsed = JSON.parse(input);
//   const out = slug === 'json-minifier' ? JSON.stringify(parsed) : ...;
//   return { meta: `${out.length.toLocaleString()} chars`, text: out, format: 'json' };
// where `input` is String(values.input || '') from line 238 (no trim, no BOM
// handling). There is no try/catch in this branch, so JSON.parse failures
// surface the engine SyntaxError message verbatim with no tool prefix.
// The registry entry (src/tools/suite/registry.ts lines 3123-3134) defines
// one textarea field ('Formatted JSON', 7 rows, action 'Minify JSON') and
// no file-import field; processDataExtras (src/tools/suite/data-extras.ts)
// has no json-minifier branch, so this branch is the only conversion.
// Every expected string below was derived by hand from those rules first;
// this script throws if the replicated code disagrees. Char counts are
// JavaScript string lengths (what the meta line reports); byte counts are
// UTF-8 byte lengths via Buffer.byteLength. Invalid-input messages are the
// engine's JSON.parse SyntaxError messages (no tool-specific prefix exists
// to quote); the browser test recomputes the expected message in-page
// instead of hard-coding an engine version. The BOM case is recorded with
// live:false: the code strips nothing, so JSON.parse throws on it in Node,
// but a pasted BOM may not survive textarea fill identically in every
// browser, so it is documented here rather than replayed live.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function minify(input) {
  const parsed = JSON.parse(input);
  const out = JSON.stringify(parsed);
  return { meta: `${out.length.toLocaleString()} chars`, text: out };
}

const byteLen = (text) => Buffer.byteLength(text, 'utf8');

const workedInput = [
  '{',
  '  "user": {',
  '    "id": 42,',
  '    "name": "Ada Lovelace",',
  '    "city": "New York",',
  '    "roles": [',
  '      "admin",',
  '      "editor"',
  '    ],',
  '    "active": true',
  '  }',
  '}',
].join('\n');

const workedOutput =
  '{"user":{"id":42,"name":"Ada Lovelace","city":"New York","roles":["admin","editor"],"active":true}}';

const CASES = [
  {
    name: 'pretty object becomes one compact line',
    live: true,
    input: workedInput,
    expected: workedOutput,
  },
  {
    name: 'nested arrays and arrays of objects lose only between-token space',
    live: true,
    input: '{\n  "tags": ["admin", "beta"],\n  "matrix": [[1, 2], [3]],\n  "items": [{"sku": "A-1", "qty": 2}, {"sku": "B-2", "qty": 1}]\n}',
    expected: '{"tags":["admin","beta"],"matrix":[[1,2],[3]],"items":[{"sku":"A-1","qty":2},{"sku":"B-2","qty":1}]}',
  },
  {
    name: 'spaces inside string values are data and stay',
    live: true,
    input: '{ "city" : "New York" , "note" : "keep  double  spaces" }',
    expected: '{"city":"New York","note":"keep  double  spaces"}',
  },
  {
    name: 'unicode and slash escapes are normalized by JSON.stringify',
    live: true,
    input: '{"letter":"\\u0041","accent":"caf\\u00e9","slash":"a\\/b","line":"x\\ny"}',
    expected: '{"letter":"A","accent":"café","slash":"a/b","line":"x\\ny"}',
  },
  {
    name: 'numbers are re-rendered: exponent and trailing zeros go',
    live: true,
    input: '{"exp":1e2,"dec":1.50,"one":1.0,"small":0.10}',
    expected: '{"exp":100,"dec":1.5,"one":1,"small":0.1}',
  },
  {
    name: 'duplicate keys keep the last value at the first position',
    live: true,
    input: '{"a":1,"b":9,"a":2}',
    expected: '{"a":2,"b":9}',
  },
  {
    name: 'top-level number minifies to itself without surrounding space',
    live: true,
    input: ' 42\n',
    expected: '42',
  },
  {
    name: 'top-level string minifies to itself',
    live: true,
    input: '"hi there"',
    expected: '"hi there"',
  },
  {
    name: 'top-level boolean minifies to itself',
    live: true,
    input: 'true',
    expected: 'true',
  },
  {
    name: 'top-level null minifies to itself',
    live: true,
    input: 'null',
    expected: 'null',
  },
  {
    name: 'already compact JSON comes back unchanged',
    live: true,
    input: '{"a":1,"b":[2,3]}',
    expected: '{"a":1,"b":[2,3]}',
  },
  {
    name: 'key order is parse order, never sorted',
    live: true,
    input: '{"z":1,"a":2,"m":3}',
    expected: '{"z":1,"a":2,"m":3}',
  },
  {
    name: 'integer-like keys enumerate in numeric order before string keys',
    live: true,
    input: '{"b":1,"2":"two","10":"ten","a":3}',
    expected: '{"2":"two","10":"ten","b":1,"a":3}',
  },
  {
    name: 'integers past the safe range lose precision through JSON.parse',
    live: true,
    input: '{"id":9007199254740993}',
    expected: '{"id":9007199254740992}',
  },
];

const ERROR_CASES = [
  { name: 'empty input is refused by JSON.parse', input: '', live: true },
  { name: 'whitespace-only input is refused by JSON.parse', input: '  \n\t ', live: true },
  { name: 'a trailing comma is refused by JSON.parse', input: '{"a":1,}', live: true },
  { name: 'a BOM-prefixed text is refused: nothing strips it before JSON.parse', input: '\uFEFF{"a":1}', live: false },
];

let failures = 0;
for (const entry of CASES) {
  let got;
  try {
    got = minify(entry.input);
  } catch (err) {
    failures += 1;
    console.error(`FAIL ${entry.name}: threw ${err.message}`);
    continue;
  }
  entry.meta = got.meta;
  entry.inputChars = entry.input.length;
  entry.outputChars = got.text.length;
  entry.inputBytes = byteLen(entry.input);
  entry.outputBytes = byteLen(got.text);
  entry.savedChars = entry.inputChars - entry.outputChars;
  entry.savedBytes = entry.inputBytes - entry.outputBytes;
  const expectedMeta = `${entry.expected.length.toLocaleString()} chars`;
  if (got.text !== entry.expected || got.meta !== expectedMeta) {
    failures += 1;
    console.error(
      `FAIL ${entry.name}:\n  got      ${JSON.stringify(got.text)} meta ${JSON.stringify(got.meta)}\n  expected ${JSON.stringify(entry.expected)} meta ${JSON.stringify(expectedMeta)}`,
    );
  } else {
    console.log(
      `ok ${entry.name} -> ${JSON.stringify(got.text)} meta ${JSON.stringify(got.meta)} chars ${entry.inputChars}->${entry.outputChars} bytes ${entry.inputBytes}->${entry.outputBytes}`,
    );
  }
}
for (const entry of ERROR_CASES) {
  try {
    minify(entry.input);
    failures += 1;
    console.error(`FAIL ${entry.name}: did not throw`);
  } catch (err) {
    entry.nodeError = err.message;
    console.log(`ok ${entry.name} -> throws ${JSON.stringify(err.message)} (Node; browser recomputes in-page)`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const worked = CASES[0];
const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-minifier`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify({
    source:
      'src/tools/suite/data-suite.ts json-minifier branch (lines 438-442, input coercion line 238), replicated in .scratch/json-minifier-probe/probe.mjs',
    workedInput,
    workedOutput,
    workedMeta: worked.meta,
    workedInputChars: worked.inputChars,
    workedOutputChars: worked.outputChars,
    workedInputBytes: worked.inputBytes,
    workedOutputBytes: worked.outputBytes,
    workedSavedChars: worked.savedChars,
    workedSavedBytes: worked.savedBytes,
    cases: CASES,
    errorCases: ERROR_CASES,
  }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
console.log(
  `worked example: input ${worked.inputChars} chars / ${worked.inputBytes} bytes -> output ${worked.outputChars} chars / ${worked.outputBytes} bytes (saved ${worked.savedChars} chars / ${worked.savedBytes} bytes), meta ${JSON.stringify(worked.meta)}`,
);
