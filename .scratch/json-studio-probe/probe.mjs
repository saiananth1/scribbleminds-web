// Probe for the json-studio tool (JSON Studio).
// Ports VERBATIM the json-studio branch in src/tools/suite/data-extras.ts
// (lines 198-219): mode coercion, JSON.parse in try/catch returning the
// engine message with meta 'JSON error.', minify via JSON.stringify(parsed),
// path mode with its own segment walk (NOT the json-path tool's tokenizer in
// src/tools/suite/data-suite.ts:486-496), and the format fall-through via
// JSON.stringify(parsed, null, 2).
// The branch returns no downloads, so no filename is asserted; the workbench
// offers Copy output only (src/tools/workbench-client.ts:139-152).
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// --- Verbatim port (data-extras.ts:198-219) ---------------------------------
function processJsonStudio(values) {
  const input = String(values.input || '');
  const mode = String(values.mode || 'format');
  try {
    const parsed = JSON.parse(input);
    if (mode === 'minify') return { text: JSON.stringify(parsed), format: 'json', meta: 'Minified JSON.' };
    if (mode === 'path') {
      const path = String(values.path || '$').trim();
      let cur = parsed;
      const cleaned = path.replace(/^\$\.?/, '');
      for (const part of cleaned.split('.').filter(Boolean)) {
        const m = /^([^[]+)(?:\[(\d+)\])?$/.exec(part);
        if (!m) throw new Error(`Unsupported path segment: ${part}`);
        if (cur && typeof cur === 'object') cur = cur[m[1]];
        if (m[2] !== undefined && Array.isArray(cur)) cur = cur[Number(m[2])];
      }
      return { meta: `Value at ${path}`, text: JSON.stringify(cur, null, 2) ?? 'undefined', format: 'json' };
    }
    return { text: JSON.stringify(parsed, null, 2), format: 'json', meta: 'Formatted JSON (2-space indent).' };
  } catch (err) {
    return { meta: 'JSON error.', text: err instanceof Error ? err.message : String(err) };
  }
}

// --- Worked document ---------------------------------------------------------
const workedInput = '{"site":"Scribbleminds","tools":612,"offline":true,"tags":["data","json"],"owner":{"name":"Ada","role":"editor"}}';

const workedFormatted = [
  '{',
  '  "site": "Scribbleminds",',
  '  "tools": 612,',
  '  "offline": true,',
  '  "tags": [',
  '    "data",',
  '    "json"',
  '  ],',
  '  "owner": {',
  '    "name": "Ada",',
  '    "role": "editor"',
  '  }',
  '}',
].join('\n');

const workedMinified = workedInput; // compact input is already single-line JSON.stringify(parsed)

const META_FORMAT = 'Formatted JSON (2-space indent).';
const META_MINIFY = 'Minified JSON.';
const META_ERROR = 'JSON error.';

// --- Live cases (hand-derived expected text, asserted against the port) -----
const cases = [
  {
    name: 'format pretty-prints a compact object with two-space indent',
    live: true, input: workedInput, mode: 'format', path: '$',
    meta: META_FORMAT, text: workedFormatted,
  },
  {
    name: 'format normalizes an already-formatted four-space document to two spaces',
    live: true,
    input: ['{', '    "a": 1,', '    "b": [', '        1,', '        2', '    ]', '}'].join('\n'),
    mode: 'format', path: '$', meta: META_FORMAT,
    text: ['{', '  "a": 1,', '  "b": [', '    1,', '    2', '  ]', '}'].join('\n'),
  },
  {
    name: 'format rewrites messy spacing around tokens',
    live: true, input: '{"a" : 1 , "b" : [ 1 , 2 ]}', mode: 'format', path: '$', meta: META_FORMAT,
    text: ['{', '  "a": 1,', '  "b": [', '    1,', '    2', '  ]', '}'].join('\n'),
  },
  {
    name: 'format already two-space formatted text is unchanged',
    live: true, input: workedFormatted, mode: 'format', path: '$',
    meta: META_FORMAT, text: workedFormatted,
  },
  {
    name: 'format ignores the JSONPath field',
    live: true, input: workedInput, mode: 'format', path: '$.owner.name',
    meta: META_FORMAT, text: workedFormatted,
  },
  {
    name: 'format top-level string scalar',
    live: true, input: '"hi"', mode: 'format', path: '$', meta: META_FORMAT, text: '"hi"',
  },
  {
    name: 'format top-level number scalar keeps 42',
    live: true, input: '42', mode: 'format', path: '$', meta: META_FORMAT, text: '42',
  },
  {
    name: 'format top-level null and boolean scalars',
    live: true, input: 'true', mode: 'format', path: '$', meta: META_FORMAT, text: 'true',
  },
  {
    name: 'format top-level null',
    live: true, input: 'null', mode: 'format', path: '$', meta: META_FORMAT, text: 'null',
  },
  {
    name: 'format numbers are reprinted 1.50 to 1.5, 1e3 to 1000, 2.0 to 2',
    live: true, input: '{"price":1.50,"kilo":1e3,"whole":2.0}', mode: 'format', path: '$', meta: META_FORMAT,
    text: ['{', '  "price": 1.5,', '  "kilo": 1000,', '  "whole": 2', '}'].join('\n'),
  },
  {
    name: 'format top-level array expands each element onto its own line',
    live: true, input: '[1,2]', mode: 'format', path: '$', meta: META_FORMAT,
    text: ['[', '  1,', '  2', ']'].join('\n'),
  },
  {
    name: 'format empty object and empty array stay on one line within an object',
    live: true, input: '{"o":{},"a":[]}', mode: 'format', path: '$', meta: META_FORMAT,
    text: ['{', '  "o": {},', '  "a": []', '}'].join('\n'),
  },
  {
    name: 'format duplicate keys keep only the last value from JSON.parse',
    live: true, input: '{"a":1,"a":"two"}', mode: 'format', path: '$', meta: META_FORMAT,
    text: ['{', '  "a": "two"', '}'].join('\n'),
  },
  {
    name: 'format integer-like keys enumerate in numeric order before string keys',
    live: true, input: '{"10":"ten","2":"two","a":1}', mode: 'format', path: '$', meta: META_FORMAT,
    text: ['{', '  "2": "two",', '  "10": "ten",', '  "a": 1', '}'].join('\n'),
  },
  {
    name: 'minify compacts the formatted worked document to one line',
    live: true, input: workedFormatted, mode: 'minify', path: '$',
    meta: META_MINIFY, text: workedMinified,
  },
  {
    name: 'minify ignores the JSONPath field',
    live: true, input: workedFormatted, mode: 'minify', path: '$.owner',
    meta: META_MINIFY, text: workedMinified,
  },
  {
    name: 'minify top-level array and scalar',
    live: true, input: '[\n  1,\n  2\n]', mode: 'minify', path: '$', meta: META_MINIFY, text: '[1,2]',
  },
  {
    name: 'minify top-level string scalar',
    live: true, input: '"hi"', mode: 'minify', path: '$', meta: META_MINIFY, text: '"hi"',
  },
  {
    name: 'path looks up a nested string value',
    live: true, input: workedInput, mode: 'path', path: '$.owner.name',
    meta: 'Value at $.owner.name', text: '"Ada"',
  },
  {
    name: 'path looks up a nested object and prints it pretty',
    live: true, input: workedInput, mode: 'path', path: '$.owner',
    meta: 'Value at $.owner',
    text: ['{', '  "name": "Ada",', '  "role": "editor"', '}'].join('\n'),
  },
  {
    name: 'path looks up an array element with one bracket index',
    live: true, input: workedInput, mode: 'path', path: '$.tags[1]',
    meta: 'Value at $.tags[1]', text: '"json"',
  },
  {
    name: 'path root dollar returns the whole document formatted',
    live: true, input: workedInput, mode: 'path', path: '$',
    meta: 'Value at $', text: workedFormatted,
  },
  {
    name: 'path without a leading dollar also works',
    live: true, input: workedInput, mode: 'path', path: 'owner.name',
    meta: 'Value at owner.name', text: '"Ada"',
  },
  {
    name: 'path empty segments between dots are skipped',
    live: true, input: workedInput, mode: 'path', path: '$.owner..name',
    meta: 'Value at $.owner..name', text: '"Ada"',
  },
  {
    name: 'path is trimmed before use and the meta names the trimmed path',
    live: true, input: workedInput, mode: 'path', path: '  $.owner.name  ',
    meta: 'Value at $.owner.name', text: '"Ada"',
  },
  {
    name: 'path miss prints the literal word undefined',
    live: true, input: workedInput, mode: 'path', path: '$.missing',
    meta: 'Value at $.missing', text: 'undefined',
  },
  {
    name: 'path miss deep under a missing key still prints undefined',
    live: true, input: workedInput, mode: 'path', path: '$.owner.missing.deep',
    meta: 'Value at $.owner.missing.deep', text: 'undefined',
  },
  {
    name: 'path array index out of range prints undefined',
    live: true, input: workedInput, mode: 'path', path: '$.tags[9]',
    meta: 'Value at $.tags[9]', text: 'undefined',
  },
  {
    name: 'path through a scalar leaves the scalar unchanged',
    live: true, input: workedInput, mode: 'path', path: '$.site.length',
    meta: 'Value at $.site.length', text: '"Scribbleminds"',
  },
  {
    name: 'path numeric segment after a dot indexes an array',
    live: true, input: workedInput, mode: 'path', path: '$.tags.1',
    meta: 'Value at $.tags.1', text: '"json"',
  },
  {
    name: 'path empty JSONPath field falls back to the root',
    live: true, input: workedInput, mode: 'path', path: '',
    meta: 'Value at $', text: workedFormatted,
  },
  {
    name: 'path unsupported bare bracket segment is a JSON error envelope',
    live: true, input: workedInput, mode: 'path', path: '$[0]',
    meta: META_ERROR, text: 'Unsupported path segment: [0]',
  },
  {
    name: 'path unsupported double bracket segment is a JSON error envelope',
    live: true, input: workedInput, mode: 'path', path: '$.tags[0][1]',
    meta: META_ERROR, text: 'Unsupported path segment: tags[0][1]',
  },
  // Probe-only: the Mode select cannot produce these values in the page.
  {
    name: 'unknown mode falls through to format',
    live: false, input: workedInput, mode: 'bogus', path: '$',
    meta: META_FORMAT, text: workedFormatted,
  },
  {
    name: 'empty mode value defaults to format',
    live: false, input: workedInput, mode: '', path: '$',
    meta: META_FORMAT, text: workedFormatted,
  },
  {
    name: 'path dollar followed directly by a key strips the dollar',
    live: false, input: workedInput, mode: 'path', path: '$owner',
    meta: 'Value at $owner',
    text: ['{', '  "name": "Ada",', '  "role": "editor"', '}'].join('\n'),
  },
];

// --- Invalid JSON: same envelope in every mode, engine message verbatim -----
function engineMessage(input) {
  try {
    JSON.parse(input);
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  throw new Error('expected JSON.parse to fail');
}

const errorInputs = [
  { name: 'empty input', input: '' },
  { name: 'whitespace only input', input: '   \n  ' },
  { name: 'trailing comma object', input: '{"a":1,}' },
  { name: 'plain text', input: 'not json' },
];

const errorCases = errorInputs.map((entry) => ({
  ...entry,
  meta: META_ERROR,
  nodeText: engineMessage(entry.input),
  modes: ['format', 'minify', 'path'],
}));

// --- Assertions ---------------------------------------------------------------
for (const entry of cases) {
  const out = processJsonStudio({ input: entry.input, mode: entry.mode, path: entry.path });
  assert.equal(out.meta, entry.meta, `${entry.name}: meta`);
  assert.equal(out.text, entry.text, `${entry.name}: text`);
  if ('format' in out) assert.equal(out.format, 'json', `${entry.name}: format`);
  assert.equal(out.downloads, undefined, `${entry.name}: no downloads`);
}

for (const entry of errorCases) {
  const results = entry.modes.map((mode) => processJsonStudio({ input: entry.input, mode, path: '$.owner.name' }));
  for (const [i, out] of results.entries()) {
    assert.equal(out.meta, META_ERROR, `${entry.name} mode=${entry.modes[i]}: meta`);
    assert.equal(out.text, entry.nodeText, `${entry.name} mode=${entry.modes[i]}: engine text`);
  }
  assert.equal(new Set(results.map((r) => r.text)).size, 1, `${entry.name}: identical text across modes`);
  assert.ok(entry.nodeText.length > 0, `${entry.name}: nodeText non-empty`);
}

// Cross-check the three worked-example outputs explicitly.
assert.equal(processJsonStudio({ input: workedInput, mode: 'format', path: '$' }).text, workedFormatted);
assert.equal(processJsonStudio({ input: workedFormatted, mode: 'minify', path: '$' }).text, workedMinified);
assert.equal(processJsonStudio({ input: workedInput, mode: 'path', path: '$.tags[1]' }).text, '"json"');

const fixture = {
  source: 'src/tools/suite/data-extras.ts json-studio branch (lines 198-219), replicated in .scratch/json-studio-probe/probe.mjs',
  metas: { format: META_FORMAT, minify: META_MINIFY, error: META_ERROR },
  worked: { input: workedInput, formatText: workedFormatted, minifyText: workedMinified },
  cases,
  errorCases,
};

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/json-studio/cases.json', import.meta.url));
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`OK: ${cases.length} cases (${cases.filter((c) => c.live).length} live) + ${errorCases.length} error inputs x 3 modes asserted; wrote ${outPath}`);
for (const entry of errorCases) console.log(`  error "${entry.name}": ${JSON.stringify(entry.nodeText)}`);
