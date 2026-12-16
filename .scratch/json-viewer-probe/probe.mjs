// Probe for json-viewer.
//
// Equivalence: view() below replicates verbatim the json-viewer branch in
// src/tools/suite/data-extras.ts (lines 173-196), with `input` coerced the
// way line 98 does it (String(values.input || ''), no trim):
//   try { parsed = JSON.parse(input); lines = [];
//         walk(value, path, depth): pad = '  '.repeat(depth);
//           array  -> `${pad}${path} — array[${length}]`, then first 200
//                     items walked at `${path}[${i}]`, depth+1; if longer, a
//                     final `${pad}  … ${length-200} more items` line.
//           object -> `${pad}${path} — object{${entries.length}}`, then
//                     first 200 entries walked at `${path}.${k}`, depth+1
//                     (NO "more items" line for objects — the asymmetry the
//                     wide-object case below pins).
//           scalar -> `${pad}${path} = ${JSON.stringify(value)}`.
//         walk(parsed, '$', 0);
//         return { meta: `Tree view, ${lines.length} node(s).`,
//                  text: lines.join('\n') }; }   // no `format`, no downloads
//   catch { throw new Error(`Invalid JSON: ${err.message}`); }
// The registry entry (src/tools/suite/registry.ts line 3914) defines a single
// textarea field (id `input`, 9 rows, jelly label 'Input text', action
// 'JSON Viewer') and no file-import field.
//
// COLLAPSIBILITY VERDICT (description vs code): the registry description
// promises a "Collapsible tree view", but the branch returns plain text and
// src/tools/workbench-client.ts renders any `text` result without
// format 'json'/'code' as a static <pre class="wb-pre"> via textContent
// (lines 134-136). There are no <details> elements, buttons or expand/
// collapse handlers anywhere in this path — every node (up to the 200-per-
// container cap) is printed expanded. The guide says so plainly.
//
// Engine variance: the invalid error is `Invalid JSON: ` plus this browser's
// own JSON.parse message, so Node messages are recorded in the fixture
// (nodeError / expectedError) and the Playwright spec recomputes the
// expected error in-page instead of hard-coding one engine's wording.
// Valid output is engine-independent: it depends only on JSON.parse +
// Object.entries order + JSON.stringify scalar rendering.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function view(rawInput) {
  const input = String(rawInput || '');
  try {
    const parsed = JSON.parse(input);
    const lines = [];
    const walk = (value, path, depth) => {
      const pad = '  '.repeat(depth);
      if (Array.isArray(value)) {
        lines.push(`${pad}${path} — array[${value.length}]`);
        value.slice(0, 200).forEach((v, i) => walk(v, `${path}[${i}]`, depth + 1));
        if (value.length > 200) lines.push(`${pad}  … ${value.length - 200} more items`);
      } else if (value && typeof value === 'object') {
        const entries = Object.entries(value);
        lines.push(`${pad}${path} — object{${entries.length}}`);
        entries.slice(0, 200).forEach(([k, v]) => walk(v, `${path}.${k}`, depth + 1));
      } else {
        lines.push(`${pad}${path} = ${JSON.stringify(value)}`);
      }
    };
    walk(parsed, '$', 0);
    return { meta: `Tree view, ${lines.length} node(s).`, text: lines.join('\n') };
  } catch (err) {
    throw new Error(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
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

// Worked example used in the guide.
const workedInput =
  '{"server":{"host":"example.com","port":8443,"tls":{"enabled":true,"cert":null}},"routes":["/api","/health"]}';
const workedOutput = [
  '$ — object{2}',
  '  $.server — object{3}',
  '    $.server.host = "example.com"',
  '    $.server.port = 8443',
  '    $.server.tls — object{2}',
  '      $.server.tls.enabled = true',
  '      $.server.tls.cert = null',
  '  $.routes — array[2]',
  '    $.routes[0] = "/api"',
  '    $.routes[1] = "/health"',
].join('\n');

const longString = 'abcdefghij'.repeat(30); // 300 chars, no truncation in processor
const wideArrayInput = JSON.stringify(Array.from({ length: 205 }, (_, i) => i));
const wideArrayExpected = [
  '$ — array[205]',
  ...Array.from({ length: 200 }, (_, i) => `  $[${i}] = ${i}`),
  '  … 5 more items',
].join('\n');

const wideObject = {};
for (let i = 0; i < 205; i += 1) wideObject[`k${i}`] = i;
const wideObjectInput = JSON.stringify(wideObject);
const wideObjectExpected = [
  '$ — object{205}',
  ...Array.from({ length: 200 }, (_, i) => `  $.k${i} = ${i}`),
].join('\n'); // entries past 200 are dropped with NO "more items" line

const VALID_CASES = [
  {
    name: 'worked example: nested object and array, first levels read top-down',
    live: true,
    input: workedInput,
    expected: workedOutput,
    meta: 'Tree view, 10 node(s).',
  },
  {
    name: 'flat object: two-space indent per level, scalar values JSON.stringify-ed',
    live: true,
    input: '{"name":"Ada","age":30,"active":true}',
    expected: '$ — object{3}\n  $.name = "Ada"\n  $.age = 30\n  $.active = true',
    meta: 'Tree view, 4 node(s).',
  },
  {
    name: 'scalars: string quotes and escapes kept, number spellings re-rendered',
    live: true,
    input: '{"s":"hi \\"there\\"\\nnext","exp":1e2,"dec":1.50,"yes":true,"no":false,"nothing":null}',
    expected:
      '$ — object{6}\n' +
      '  $.s = "hi \\"there\\"\\nnext"\n' +
      '  $.exp = 100\n' +
      '  $.dec = 1.5\n' +
      '  $.yes = true\n' +
      '  $.no = false\n' +
      '  $.nothing = null',
    meta: 'Tree view, 7 node(s).',
  },
  {
    name: 'empty containers are single lines with zero counts and no children',
    live: true,
    input: '{"empty_obj":{},"empty_arr":[],"nested":{"also_empty":{}}}',
    expected:
      '$ — object{3}\n  $.empty_obj — object{0}\n  $.empty_arr — array[0]\n' +
      '  $.nested — object{1}\n    $.nested.also_empty — object{0}',
    meta: 'Tree view, 5 node(s).',
  },
  {
    name: 'top-level empty object and array',
    live: true,
    input: '{}',
    expected: '$ — object{0}',
    meta: 'Tree view, 1 node(s).',
  },
  {
    name: 'top-level empty array',
    live: true,
    input: '[]',
    expected: '$ — array[0]',
    meta: 'Tree view, 1 node(s).',
  },
  {
    name: 'top-level scalars: string, number, boolean and null after $ =',
    live: true,
    input: '"hi there"',
    expected: '$ = "hi there"',
    meta: 'Tree view, 1 node(s).',
  },
  {
    name: 'top-level number scalar with surrounding whitespace',
    live: true,
    input: ' 42\n',
    expected: '$ = 42',
    meta: 'Tree view, 1 node(s).',
  },
  {
    name: 'top-level array of scalars uses bracket indices',
    live: true,
    input: '[1,"two",true,null]',
    expected: '$ — array[4]\n  $[0] = 1\n  $[1] = "two"\n  $[2] = true\n  $[3] = null',
    meta: 'Tree view, 5 node(s).',
  },
  {
    name: 'deep nesting: no depth limit in the walk, two more spaces per level',
    live: true,
    input: '{"a":{"b":{"c":{"d":{"e":{"f":7}}}}}}',
    expected:
      '$ — object{1}\n  $.a — object{1}\n    $.a.b — object{1}\n      $.a.b.c — object{1}\n' +
      '        $.a.b.c.d — object{1}\n          $.a.b.c.d.e — object{1}\n            $.a.b.c.d.e.f = 7',
    meta: 'Tree view, 7 node(s).',
  },
  {
    name: 'long string value is printed whole on one line, never truncated by the processor',
    live: true,
    input: JSON.stringify({ bio: longString }),
    expected: `$ — object{1}\n  $.bio = ${JSON.stringify(longString)}`,
    meta: 'Tree view, 2 node(s).',
  },
  {
    name: 'keys are interpolated unquoted: dots, spaces and empty key stay ambiguous in the path',
    live: true,
    input: '{"a.b":1,"sp ace":2,"":3}',
    expected: '$ — object{3}\n  $.a.b = 1\n  $.sp ace = 2\n  $. = 3',
    meta: 'Tree view, 4 node(s).',
  },
  {
    name: 'duplicate keys collapse after parsing: last value wins, count is 1',
    live: true,
    input: '{"a":1,"a":2}',
    expected: '$ — object{1}\n  $.a = 2',
    meta: 'Tree view, 2 node(s).',
  },
  {
    name: 'array wider than 200: first 200 items plus a "more items" line',
    live: true,
    input: wideArrayInput,
    expected: wideArrayExpected,
    meta: 'Tree view, 202 node(s).',
  },
  {
    name: 'object wider than 200: first 200 entries only, silently, no "more items" line',
    live: true,
    input: wideObjectInput,
    expected: wideObjectExpected,
    meta: 'Tree view, 201 node(s).',
  },
];

const INVALID_CASES = [
  {
    name: 'empty input: invalid, no tree is produced',
    live: true,
    input: '',
  },
  {
    name: 'whitespace-only input: invalid like empty',
    live: true,
    input: '  \n\t ',
  },
  {
    name: 'trailing comma: invalid',
    live: true,
    input: '{"a":1,}',
  },
  {
    name: 'bad token (tru): invalid',
    live: true,
    input: '{"a": tru}',
  },
  {
    name: 'single-quoted key: invalid',
    live: true,
    input: "{'a': 1}",
  },
];

let failures = 0;
for (const entry of VALID_CASES) {
  let got;
  try {
    got = view(entry.input);
  } catch (err) {
    failures += 1;
    console.error(`FAIL ${entry.name}: threw ${JSON.stringify(err.message)}`);
    continue;
  }
  // Collapsibility pin: the output is plain text lines, never markup.
  const hasMarkup = got.text.includes('<details') || got.text.includes('<summary');
  if (got.text !== entry.expected || got.meta !== entry.meta || hasMarkup) {
    failures += 1;
    console.error(
      `FAIL ${entry.name}:\n  got      text ${JSON.stringify(got.text)} meta ${JSON.stringify(got.meta)}\n  expected text ${JSON.stringify(entry.expected)} meta ${JSON.stringify(entry.meta)}`,
    );
  } else {
    console.log(`ok valid ${entry.name} -> meta ${JSON.stringify(got.meta)} (${got.text.split('\n').length} lines)`);
  }
}
// Pin the 200 caps explicitly (the asymmetry a reader must not miss).
const wideArr = view(wideArrayInput);
const wideObj = view(wideObjectInput);
if (!wideArr.text.endsWith('\n  … 5 more items')) { failures += 1; console.error('FAIL wide array more-items line'); }
if (wideObj.text.includes('more items') || wideObj.text.includes('$.k200')) {
  failures += 1;
  console.error('FAIL wide object should drop entries past 200 silently');
}
const longOut = view(JSON.stringify({ bio: longString }));
if (!longOut.text.includes(longString) || longOut.text.split('\n').length !== 2) {
  failures += 1;
  console.error('FAIL long string must appear whole on one line');
}

for (const entry of INVALID_CASES) {
  const raw = nodeError(entry.input);
  const expectedError = `Invalid JSON: ${raw}`;
  entry.nodeError = raw;
  entry.expectedError = expectedError;
  let thrown = null;
  try {
    view(entry.input);
  } catch (err) {
    thrown = err.message;
  }
  if (!raw || thrown !== expectedError) {
    failures += 1;
    console.error(
      `FAIL ${entry.name}:\n  got      thrown ${JSON.stringify(thrown)}\n  expected thrown ${JSON.stringify(expectedError)}`,
    );
  } else {
    console.log(`ok invalid ${entry.name} -> ${JSON.stringify(thrown)}`);
  }
}
if (failures) throw new Error(`${failures} probe case(s) failed`);

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixtureDir = `${root}tests/fixtures/examples/json-viewer`;
await mkdir(fixtureDir, { recursive: true });
await writeFile(
  `${fixtureDir}/cases.json`,
  `${JSON.stringify(
    {
      source:
        'src/tools/suite/data-extras.ts json-viewer branch (lines 173-196, input coercion line 98), replicated in .scratch/json-viewer-probe/probe.mjs',
      nodeVersion: process.version,
      workedInput,
      workedOutput,
      workedMeta: 'Tree view, 10 node(s).',
      validCases: VALID_CASES,
      invalidCases: INVALID_CASES,
    },
    null,
    2,
  )}\n`,
  'utf8',
);
console.log(`wrote ${fixtureDir}/cases.json`);
console.log(`worked example (Node ${process.version}):\n${workedOutput}`);
